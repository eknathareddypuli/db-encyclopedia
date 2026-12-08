// Incident playbooks: symptom → diagnose → fix → prevent.
// PostgreSQL queries were run against PostgreSQL 16; Redis commands against a local Redis.
const playbooks = [
{ id:'conn-exhaustion', title:'Connection exhaustion', db:'PostgreSQL', sev:'SEV1',
  symptom:['App logs "FATAL: sorry, too many clients already"','Health checks fail while database CPU looks normal','Connection count sits at max_connections'],
  diagnose:`SELECT count(*), state FROM pg_stat_activity GROUP BY state ORDER BY 1 DESC;
SELECT usename, application_name, client_addr, count(*)
FROM pg_stat_activity GROUP BY 1,2,3 ORDER BY 4 DESC LIMIT 10;
SHOW max_connections;`,
  fix:['Find the service that holds most connections and scale it down or restart it','Terminate sessions idle in a transaction for too long','Put PgBouncer (transaction mode) or RDS Proxy in front'],
  cmd:`SELECT pg_terminate_backend(pid) FROM pg_stat_activity
WHERE state = 'idle in transaction' AND state_change < now() - interval '5 minutes';`,
  prevent:['Size pools so that pods × pool size stays below max_connections','Set idle_in_transaction_session_timeout','Alert at 80% of max_connections'] },
{ id:'replication-lag', title:'Replication lag', db:'PostgreSQL', sev:'SEV2',
  symptom:['Users do not see their own writes','Replica lag alert fires','WAL on the primary keeps growing'],
  diagnose:`-- on the primary
SELECT application_name, state, sync_state,
       pg_wal_lsn_diff(pg_current_wal_lsn(), replay_lsn) AS replay_lag_bytes,
       write_lag, flush_lag, replay_lag
FROM pg_stat_replication;
-- on the replica
SELECT now() - pg_last_xact_replay_timestamp() AS apply_delay;`,
  fix:['Route read-after-write traffic to the primary','Stop or throttle the bulk job that is producing WAL','Check replica disk I/O and long queries that block replay'],
  cmd:`-- on the replica: see queries that may conflict with replay
SELECT pid, now() - query_start AS runtime, left(query, 80)
FROM pg_stat_activity WHERE state = 'active' ORDER BY 2 DESC;`,
  prevent:['Alert on lag in both bytes and seconds','Batch large writes','Give replicas the same disk class as the primary'] },
{ id:'wal-disk-full', title:'Disk filling with WAL', db:'PostgreSQL', sev:'SEV1',
  symptom:['pg_wal grows without stopping','"No space left on device"; server may shut down','An inactive replication slot or failing archive command'],
  diagnose:`SELECT slot_name, active,
       pg_size_pretty(pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn)) AS retained
FROM pg_replication_slots ORDER BY pg_wal_lsn_diff(pg_current_wal_lsn(), restart_lsn) DESC;
SELECT archived_count, failed_count, last_failed_wal, last_failed_time FROM pg_stat_archiver;`,
  fix:['Add disk space first if you can','Repair the archive command, or drop a slot whose consumer is gone for good (that replica must be rebuilt)','Never delete files in pg_wal by hand'],
  cmd:`SELECT pg_drop_replication_slot('dead_slot_name');
CHECKPOINT;`,
  prevent:['Set max_slot_wal_keep_size','Alert on inactive slots and on pg_stat_archiver failures','Keep WAL on a volume with headroom'] },
{ id:'xid-wraparound', title:'Transaction ID wraparound', db:'PostgreSQL', sev:'SEV1',
  symptom:['Warnings that the database "must be vacuumed within N transactions"','Writes are refused to protect data','Autovacuum (to prevent wraparound) running for hours'],
  diagnose:`SELECT datname, age(datfrozenxid) AS xid_age FROM pg_database ORDER BY 2 DESC;
SELECT c.oid::regclass AS table_name, age(c.relfrozenxid) AS xid_age,
       pg_size_pretty(pg_total_relation_size(c.oid)) AS size
FROM pg_class c WHERE c.relkind IN ('r','m','t')
ORDER BY 2 DESC LIMIT 10;`,
  fix:['Remove what holds the horizon back: old transactions, stale slots, orphaned prepared transactions','Run VACUUM on the oldest tables, starting with the highest age','Follow the documentation for your major version before attempting single-user mode'],
  cmd:`SELECT pid, xact_start, state, left(query,80) FROM pg_stat_activity
WHERE backend_xmin IS NOT NULL ORDER BY age(backend_xmin) DESC LIMIT 5;
SELECT gid, prepared FROM pg_prepared_xacts;
VACUUM (VERBOSE) your_oldest_table;`,
  prevent:['Alert when xid age passes 1 billion','Tune autovacuum per table on write-heavy tables','Never switch autovacuum off'] },
{ id:'lock-pileup', title:'Lock pile-up and deadlocks', db:'PostgreSQL', sev:'SEV2',
  symptom:['Many queries "waiting" at once','"deadlock detected" errors','A migration seems to freeze the whole table'],
  diagnose:`SELECT pid, pg_blocking_pids(pid) AS blocked_by, wait_event_type,
       now() - query_start AS waiting, left(query, 80)
FROM pg_stat_activity WHERE cardinality(pg_blocking_pids(pid)) > 0;`,
  fix:['Cancel the blocker at the head of the chain (cancel before terminate)','For deadlocks, make every code path lock rows in the same order and retry'],
  cmd:`SELECT pg_cancel_backend(12345);     -- polite
SELECT pg_terminate_backend(12345);  -- if cancel is not enough`,
  prevent:['Set lock_timeout in migrations','Keep transactions short','Use CREATE INDEX CONCURRENTLY'] },
{ id:'slow-query', title:'Sudden slow query', db:'PostgreSQL', sev:'SEV2',
  symptom:['p99 latency jumps with no deploy','One query dominates database time','Plan changed from index scan to sequential scan'],
  diagnose:`-- needs the pg_stat_statements extension
SELECT calls, round(mean_exec_time::numeric,1) AS mean_ms,
       round(total_exec_time::numeric) AS total_ms, left(query,100)
FROM pg_stat_statements ORDER BY total_exec_time DESC LIMIT 10;
SELECT relname, last_analyze, last_autoanalyze, n_dead_tup
FROM pg_stat_user_tables ORDER BY n_dead_tup DESC LIMIT 10;`,
  fix:['Run EXPLAIN (ANALYZE, BUFFERS) on the query (ANALYZE really executes it)','Refresh statistics with ANALYZE','Add the missing index concurrently'],
  cmd:`ANALYZE your_table;
CREATE INDEX CONCURRENTLY idx_name ON your_table (col1, col2);`,
  prevent:['Keep pg_stat_statements on','Review plans for new queries','Watch table and index bloat'] },
{ id:'int-exhaustion', title:'Integer primary key running out', db:'Any SQL', sev:'SEV1',
  symptom:['Inserts fail: "integer out of range" or sequence reached maximum','The app turns read-only for one table'],
  diagnose:`SELECT schemaname, sequencename, data_type, last_value, max_value,
       round(100.0 * last_value / max_value, 1) AS pct_used
FROM pg_sequences WHERE last_value IS NOT NULL ORDER BY pct_used DESC;`,
  fix:['Add a bigint column, backfill in batches, then swap (expand/contract)','Check every foreign key that references the column: it must become bigint too'],
  cmd:`ALTER TABLE events ADD COLUMN id_new bigint;
-- keep new rows in sync with a trigger, backfill in batches,
-- build a unique index CONCURRENTLY, then swap in one short transaction`,
  prevent:['Use bigint identity columns for new tables','Alert at 50% of any sequence or column limit'] },
{ id:'redis-oom', title:'Redis out of memory', db:'Redis / Valkey', sev:'SEV2',
  symptom:['"OOM command not allowed when used memory > maxmemory"','Evictions spike, hit rate drops','The container is OOMKilled'],
  diagnose:`redis-cli INFO memory
redis-cli INFO stats
redis-cli CONFIG GET maxmemory*
redis-cli --bigkeys`,
  fix:['Raise maxmemory or add shards','For a pure cache choose an eviction policy such as allkeys-lru','Add TTLs and delete big keys with UNLINK (non-blocking)'],
  cmd:`redis-cli CONFIG SET maxmemory-policy allkeys-lru
redis-cli UNLINK big:key`,
  prevent:['Leave headroom for fork during persistence','Set the container limit above maxmemory','Never store keys without a plan for expiry'] },
{ id:'cache-stampede', title:'Cache stampede', db:'Cache + DB', sev:'SEV1',
  symptom:['Cache hit rate collapses after a restart or mass expiry','Database load multiplies; timeouts cause retries','Restarting only makes it worse'],
  diagnose:`redis-cli INFO stats | grep keyspace_
SELECT left(query,80), count(*) FROM pg_stat_activity
WHERE state='active' GROUP BY 1 ORDER BY 2 DESC LIMIT 5;`,
  fix:['Throttle or shed traffic at the edge','Let one request rebuild each key while others wait or get stale data','Warm the cache, then raise limits in small steps'],
  cmd:`SET lock:user:42 1 NX EX 10    -- only the winner rebuilds`,
  prevent:['Add random jitter to TTLs','Restart cache nodes a few at a time','Use client backoff with jitter'] },
{ id:'etcd-quorum', title:'etcd quorum loss or database full', db:'etcd', sev:'SEV1',
  symptom:['Kubernetes API is read-only or timing out','"etcdserver: mvcc: database space exceeded"','Frequent leader changes'],
  diagnose:`etcdctl endpoint status --cluster -w table
etcdctl endpoint health --cluster
etcdctl alarm list`,
  fix:['Quorum lost: bring failed members back first; restoring from a snapshot is the last resort','Space exceeded: compact, defragment one member at a time, then disarm the alarm'],
  cmd:`rev=$(etcdctl endpoint status -w json | grep -o '"revision":[0-9]*' | head -1 | cut -d: -f2)
etcdctl compact $rev
etcdctl defrag            # one endpoint at a time
etcdctl alarm disarm`,
  prevent:['Run 3 or 5 members on fast SSDs','Schedule compaction','Take and test snapshots (etcdctl snapshot save)'] },
{ id:'split-brain', title:'Split brain after failover', db:'Any replicated DB', sev:'SEV1',
  symptom:['Two nodes accept writes','Data differs between regions','A network blip triggered automatic promotion'],
  diagnose:`-- run on every node: only one may answer false
SELECT pg_is_in_recovery();
SELECT pg_current_wal_lsn();   -- primaries only`,
  fix:['Fence the stale primary immediately (stop it or cut it off)','Save its unreplicated writes before rebuilding it','Reconcile data deliberately; do not guess'],
  cmd:`pg_rewind --target-pgdata=$PGDATA --source-server="host=new-primary user=rewind dbname=postgres"`,
  prevent:['Use quorum-based failover with fencing (Patroni, CloudNativePG)','Decide in advance if cross-region failover may be automatic','Rehearse failover'] },
{ id:'bad-delete', title:'Accidental delete or drop', db:'Any', sev:'SEV1',
  symptom:['A table or rows vanished after a script or migration','Replicas show the same loss'],
  diagnose:`-- find when it happened: audit log, deploy log, then
SELECT now(), pg_current_wal_lsn();`,
  fix:['Stop the writer and note the exact time','Restore a backup to a NEW server and replay to just before the mistake (PITR)','Copy only the lost rows back'],
  cmd:`# postgresql.conf on the restore server (plus an empty recovery.signal file)
restore_command = 'cp /wal_archive/%f %p'
recovery_target_time = '2026-12-08 10:41:00+05:30'
recovery_target_action = 'pause'`,
  prevent:['Test restores on a schedule','Dry-run destructive scripts and verify what each ID refers to','Soft delete with a delay before purge'] }
];
