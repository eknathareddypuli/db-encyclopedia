# DB Encyclopedia

> An offline-first database reference — 44 databases, 8 step-through animations, 12 incident playbooks, 13 real-world incident write-ups, 207 quiz questions and 12 tools.

**Live:** https://db.eknathalabs.com

Part of the [EknathaLabs](https://github.com/eknatha) ecosystem. No libraries, no build step, no cookies, no ads, no analytics. Works offline after the first visit.

**One external request:** an anonymous visit counter (hits.sh), loaded once per page view on the live domain only, with no referrer. As with any web request, that service sees the visitor's IP address.

---

## What's Inside

| Section | Contents |
|---|---|
| **Encyclopedia** | 44 database profiles across 10 families, shareable links, compare up to 3 |
| **Animations** | Query path, WAL recovery, MVCC, replication, Raft, B-tree vs LSM, sharding, HNSW |
| **Incident Playbooks** | 12: symptom, diagnose, fix, prevent |
| **Real-world Incidents** | 13 public incidents with sources and lessons |
| **Break-it Labs** | 5 decision exercises |
| **Zero-downtime** | Expand/contract and major upgrades |
| **Terraform Starters** | AWS and Azure |
| **Search** | `Ctrl+K` across everything |
| **Comparison Matrix** | 18 databases, 8 sortable columns |
| **Decision Wizard** | Guided database selection by workload |
| **AI Advisor** | Offline rule-based recommendation engine |
| **Cloud Services** | Managed offerings across AWS / Azure / GCP |
| **K8s Operators** | Running databases on Kubernetes |
| **Cheat Sheets** | psql, mysql, redis, cassandra |
| **Tutorials** | 16 hands-on guides |
| **Query Explainer** | Plain-English SQL breakdown |
| **Glossary** | 73 terms |
| **Isolation Lab** | Step-through transaction anomaly visualizer |
| **Quiz** | 207 questions across 9 categories, options shuffled each run |
| **Daily Challenge** | 8 challenges with streak tracking |
| **Data Type Picker** | Choose the right column type |
| **Tools** | 12 interactive calculators and planners |

## Theming

Dark by default, with a light theme toggled from the nav. Resolution order: saved choice → OS `prefers-color-scheme` → dark. The choice persists in `localStorage`; if storage is unavailable the toggle still works for the session.

An inline snippet in `<head>` applies the theme before first paint, so there is no flash of the wrong theme on load. All colour is defined as CSS custom properties on `:root` and overridden under `[data-theme="light"]` — accents keep their hue across themes so the isolation lab and badges retain their semantic colour coding.

---

## The 44 Databases

**Relational (9)** — PostgreSQL, MySQL, MariaDB, SQL Server, Oracle, SQLite, Neon, Supabase, PlanetScale
**Document (3)** — MongoDB, Couchbase, Firestore
**Key-Value (6)** — Redis, Memcached, DynamoDB, etcd, Valkey, DragonflyDB
**Columnar (5)** — Cassandra, HBase, ClickHouse, DuckDB, ScyllaDB
**Graph (2)** — Neo4j, Neptune
**Time-Series (3)** — InfluxDB, TimescaleDB, VictoriaMetrics
**NewSQL (4)** — CockroachDB, TiDB, YugabyteDB, Spanner
**Search (2)** — Elasticsearch, OpenSearch
**Vector / AI (6)** — pgvector, Qdrant, Milvus, Weaviate, Pinecone, Chroma
**Cloud Warehouse (4)** — Snowflake, BigQuery, Redshift, Databricks

---

## Isolation Lab

An interactive visualizer for transaction isolation. Pick an anomaly and an isolation level, then step through two concurrent sessions to see exactly what each transaction observes at every moment.

**Anomalies:** Dirty Read · Non-Repeatable Read · Phantom Read · Lost Update · Write Skew
**Levels:** Read Uncommitted · Read Committed · Repeatable Read · Serializable

Behaviour reflects **PostgreSQL** semantics — including the details most references skip: Read Uncommitted is silently upgraded to Read Committed, Repeatable Read is snapshot isolation and therefore prevents phantoms (unlike the ANSI standard), and Serializable uses SSI, aborting conflicting transactions with `SQLSTATE 40001` rather than blocking.

---

## Quiz — 207 Questions

| Category | Count |
|---|---|
| SQL & Relational | 29 |
| NoSQL | 23 |
| Performance | 25 |
| Transactions & Isolation | 25 |
| Vector & AI | 25 |
| K8s & Operators | 21 |
| Replication & HA | 19 |
| Cloud & Warehouse | 20 |
| Security & Ops | 20 |

Every question ships with a detailed explanation, not just an answer key.

---

## Animation Rules

1. Motion only to explain a change of state.
2. A colour always means the same thing: blue read, amber write, dashed purple uncommitted, green done, dotted red failed. Each also has a symbol or line style.
3. Nothing autoplays. With reduced motion on, animations become step-by-step.
4. SVG and CSS only, no libraries.

## Maintaining

- Add or rename a file → add it to `ASSETS` in `sw.js` and bump `CACHE`.
- New incident → `js/data/incidents.js`, always with a source URL.
- New animation → a scene in `js/anim/scenes.js`.

## Accuracy

Licence and service-status updates were checked in December 2026 for Redis, Elasticsearch, CockroachDB, MongoDB and MariaDB; other profiles have not been re-verified. Check official docs before relying on a detail.

## Design Principles

- **Offline-first** — no CDNs or external fonts; `sw.js` caches every file (the visit counter is the one exception to "no external requests")
- **Themeable** — dark (default) and light, all colour flows through CSS custom properties
- **Zero dependencies** — vanilla JS, no framework, no bundler
- **Data/logic separation** — content lives in `js/data/`, behaviour in modules
- **Progressive enhancement** — every section degrades gracefully in isolation

---

## License

MIT — content and code free to use with attribution.

Built by [Eknatha](https://github.com/eknatha) · [EknathaLabs](https://eknathalabs.com)
