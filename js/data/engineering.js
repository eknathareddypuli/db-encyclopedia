// "Break it" labs, zero-downtime guides and Terraform starters.
const breakLabs = [
{id:'lab-conn', title:'Black Friday: connections are maxed out', setup:'max_connections = 200. 40 pods × 10 connections each. Autoscaler wants 60 pods.',
 choices:[
  {t:'Raise max_connections to 2000',ok:false,r:'Needs a restart, and each backend is a process. Memory and context switching grow and latency gets worse.'},
  {t:'Add PgBouncer in transaction mode',ok:true,r:'Hundreds of clients share a small set of server connections. Check for session features (temp tables, session SET) that transaction pooling breaks.'},
  {t:'Restart the database',ok:false,r:'Every client reconnects at once and you are back at the limit, now with a cold cache.'}]},
{id:'lab-disk', title:'3 a.m.: the WAL disk is 97% full', setup:'A reporting replica was deleted last week. Its replication slot still exists.',
 choices:[
  {t:'Delete old files in pg_wal',ok:false,r:'This can corrupt the cluster beyond recovery. Never do it.'},
  {t:'Drop the inactive replication slot',ok:true,r:'The primary may now recycle WAL at the next checkpoint. Then set max_slot_wal_keep_size.'},
  {t:'Turn off fsync',ok:false,r:'Does not free space and risks corruption on a crash.'}]},
{id:'lab-cache', title:'Cache cluster restarted at peak', setup:'Hit rate fell from 99% to 20%. Database CPU is at 100%.',
 choices:[
  {t:'Scale up app pods',ok:false,r:'More clients means more misses and more database load. The spiral gets faster.'},
  {t:'Throttle traffic and let the cache warm',ok:true,r:'Load drops below database capacity, keys refill, then you can raise the limit in steps. Slack recovered this way.'},
  {t:'Flush the cache and start clean',ok:false,r:'You remove the little cache you still have.'}]},
{id:'lab-ddl', title:'A migration froze checkout', setup:'ALTER TABLE orders is waiting behind a long report. Every new query on orders now queues behind the ALTER.',
 choices:[
  {t:'Wait for it to finish',ok:false,r:'The queue keeps growing until connections run out.'},
  {t:'Cancel the ALTER, retry with lock_timeout',ok:true,r:'The queue drains at once. Retry with SET lock_timeout = \'2s\' in a quiet period.'},
  {t:'Kill all sessions',ok:false,r:'Drops healthy work too, and the app reconnects into the same pattern if the migration is retried.'}]},
{id:'lab-split', title:'Region link flapped and a standby was promoted', setup:'The old primary is back and still accepting writes.',
 choices:[
  {t:'Let both run and merge later',ok:false,r:'Every minute adds conflicting rows that someone must reconcile by hand.'},
  {t:'Fence the old primary, then rewind it',ok:true,r:'Writes stop diverging. Export its unreplicated rows first, because pg_rewind discards them.'},
  {t:'Switch back to the old primary immediately',ok:false,r:'You lose what the new primary accepted. GitHub’s 2018 incident shows how costly divergence is.'}]}
];

const zeroDowntime = [
{id:'expand-contract', title:'Rename a column without downtime (expand → migrate → contract)', steps:[
 ['Expand','Add the new column. Nullable, no rewrite.',`SET lock_timeout = '2s';
ALTER TABLE users ADD COLUMN full_name text;`],
 ['Dual write','Deploy code that writes both columns and still reads the old one.',''],
 ['Backfill','Copy in small batches so locks and WAL stay small.',`UPDATE users SET full_name = name
WHERE id IN (SELECT id FROM users WHERE full_name IS NULL AND name IS NOT NULL
             ORDER BY id LIMIT 5000);`],
 ['Switch reads','Deploy code that reads the new column.',''],
 ['Contract','After a safe soak period, stop writing the old column and drop it.',`ALTER TABLE users DROP COLUMN name;`]]},
{id:'major-upgrade', title:'Major version upgrade with logical replication', steps:[
 ['Prepare','Set wal_level = logical on the old server. Every table needs a primary key or replica identity.',''],
 ['Copy schema','Dump schema only and load it into the new version.',`pg_dump --schema-only "$OLD" | psql "$NEW"`],
 ['Replicate','Publish on old, subscribe on new.',`-- old
CREATE PUBLICATION upgrade_pub FOR ALL TABLES;
-- new
CREATE SUBSCRIPTION upgrade_sub CONNECTION 'host=old dbname=app user=repl'
PUBLICATION upgrade_pub;`],
 ['Cut over','Stop writes, wait for lag to reach zero, copy sequence values (they are not replicated), repoint the app.',''],
 ['Keep a way back','Leave the old server intact until you are sure.','']]}
];

const terraformSnippets = [
{id:'aws-pg', cloud:'AWS', title:'RDS for PostgreSQL, Multi-AZ', code:`resource "aws_db_instance" "app" {
  identifier                  = "app-pg"
  engine                      = "postgres"
  engine_version              = "16"
  instance_class              = "db.t4g.medium"
  allocated_storage           = 50
  max_allocated_storage       = 200
  storage_encrypted           = true
  db_name                     = "app"
  username                    = "app_admin"
  manage_master_user_password = true   # secret lives in Secrets Manager
  multi_az                    = true
  publicly_accessible         = false
  backup_retention_period     = 7
  deletion_protection         = true
  skip_final_snapshot         = false
  final_snapshot_identifier   = "app-pg-final"
}`},
{id:'aws-cache', cloud:'AWS', title:'ElastiCache for Valkey', code:`resource "aws_elasticache_replication_group" "app" {
  replication_group_id       = "app-cache"
  description                = "App cache"
  engine                     = "valkey"
  node_type                  = "cache.t4g.small"
  num_cache_clusters         = 2
  automatic_failover_enabled = true
  multi_az_enabled           = true
  at_rest_encryption_enabled = true
  transit_encryption_enabled = true
}`},
{id:'azure-pg', cloud:'Azure', title:'PostgreSQL Flexible Server, zone redundant', code:`resource "azurerm_resource_group" "app" {
  name     = "rg-app-data"
  location = "centralindia"
}

variable "pg_password" {
  type      = string
  sensitive = true
}

resource "azurerm_postgresql_flexible_server" "app" {
  name                   = "app-pg-example"
  resource_group_name    = azurerm_resource_group.app.name
  location               = azurerm_resource_group.app.location
  version                = "16"
  administrator_login    = "app_admin"
  administrator_password = var.pg_password
  sku_name               = "GP_Standard_D2s_v3"
  storage_mb             = 65536
  backup_retention_days  = 7
  zone                   = "1"

  high_availability {
    mode                      = "ZoneRedundant"
    standby_availability_zone = "2"
  }
}`},
{id:'azure-redis', cloud:'Azure', title:'Azure Managed Redis', code:`# uses azurerm_resource_group.app from the PostgreSQL snippet
resource "azurerm_managed_redis" "app" {
  name                = "app-redis-example"
  resource_group_name = azurerm_resource_group.app.name
  location            = azurerm_resource_group.app.location
  sku_name            = "Balanced_B3"

  default_database {}
}`}
];
