// Scene data for the step-through player. Coordinates are node centres in a 600×360 stage.
// States: idle · read · write · pending (uncommitted) · ok (committed/durable) · fail · dim
const B  = (id,x,y,label,o) => Object.assign({id,t:'box',x,y,w:104,h:46,label,s:'idle'},o||{});
const D  = (id,x,y,label,o) => Object.assign({id,t:'dot',x,y,r:15,label,s:'idle'},o||{});
const E_ = (id,from,to,o)   => Object.assign({id,t:'edge',from,to,s:'idle'},o||{});
const T  = (id,x,y,label,o) => Object.assign({id,t:'text',x,y,label,s:'idle'},o||{});
const step = (c,set) => ({c,set:set||{}});

const animScenes = [];

// 1. Life of a query -------------------------------------------------------
(function(){
  const nodes = [
    E_('e1','cl','pa'),E_('e2','pa','pl'),E_('e3','pl','ex'),E_('e4','ex','bc'),E_('e5','bc','dk'),
    B('cl',70,70,'Client'),B('pa',225,70,'Parser'),B('pl',380,70,'Planner'),B('ex',525,70,'Executor'),
    B('bc',525,220,'Buffer cache',{sub:'memory',w:120}),B('dk',300,220,'Disk',{sub:'data files'}),
    D('q',70,128,'Q',{s:'read'}),T('info',300,320,'SELECT * FROM users WHERE id = 42')
  ];
  const head = [
    step('The client sends SQL over the connection.'),
    step('The parser checks syntax and turns the text into a parse tree.',{q:{x:225},pa:{s:'read'},e1:{s:'read'}}),
    step('The planner compares strategies using table statistics and picks the cheapest: an index scan on users_pkey.',{q:{x:380},pl:{s:'read'},e2:{s:'read'},info:{label:'Index Scan using users_pkey'}}),
    step('The executor runs the plan and asks for the pages it needs.',{q:{x:525},ex:{s:'read'},e3:{s:'read'}})
  ];
  animScenes.push({id:'query', title:'Life of a query', desc:'From SQL text to rows.', nodes, variants:[
    {name:'Cache miss', steps:head.concat([
      step('The page is not in the buffer cache. This is a miss.',{q:{y:165},bc:{s:'fail',sub:'miss'},e4:{s:'read'}}),
      step('The page is read from disk (or the OS page cache). This is the slow part.',{q:{x:300,y:165},dk:{s:'read'},e5:{s:'read'}}),
      step('The page is copied into the buffer cache so the next query finds it in memory.',{q:{x:525},bc:{s:'ok',sub:'page cached'}}),
      step('Rows travel back to the client.',{q:{x:70,y:128,label:'✓',s:'ok'},cl:{s:'ok'}})])},
    {name:'Cache hit', steps:head.concat([
      step('The page is already in the buffer cache. No disk read is needed.',{q:{y:165},bc:{s:'ok',sub:'hit'},e4:{s:'read'}}),
      step('Rows go straight back to the client.',{q:{x:70,y:128,label:'✓',s:'ok'},cl:{s:'ok'}})])}
  ]});
})();

// 2. WAL and crash recovery ------------------------------------------------
(function(){
  const nodes = [
    E_('e1','cl','bf'),E_('e2','bf','wm'),E_('e3','wm','wd'),
    B('cl',70,90,'Client'),
    B('bf',250,90,'Buffer page',{sub:'balance=100',w:130}),B('wm',460,90,'WAL buffer',{sub:'empty',w:130}),
    B('df',250,260,'Data file',{sub:'balance=100',w:130}),B('wd',460,260,'WAL on disk',{sub:'empty',w:130}),
    T('mem',355,30,'MEMORY — lost on crash'),T('dsk',355,320,'DISK — survives a crash'),T('boom',100,200,'',{s:'fail'})
  ];
  const start = [
    step('The balance is 100, both in memory and on disk.'),
    step('UPDATE changes the page in memory only. The page is now dirty and uncommitted.',{bf:{s:'pending',sub:'balance=900'},e1:{s:'write'}}),
    step('The change is also described in a WAL record, still in memory.',{wm:{s:'pending',sub:'set 900'},e2:{s:'write'}})
  ];
  animScenes.push({id:'wal', title:'WAL and crash recovery', desc:'Why a committed write survives a power cut.', nodes, variants:[
    {name:'Crash after COMMIT', steps:start.concat([
      step('COMMIT flushes the WAL (change + commit record) to disk with fsync.',{wd:{s:'ok',sub:'set 900 + COMMIT'},wm:{s:'ok'},e3:{s:'write'}}),
      step('Only now is the client told "committed". The data file still says 100, and that is fine.',{cl:{s:'ok'},bf:{s:'ok'}}),
      step('Crash. Everything in memory disappears.',{bf:{s:'fail',sub:'lost'},wm:{s:'fail',sub:'lost'},boom:{label:'⚡ CRASH'},cl:{s:'idle'}}),
      step('On restart, recovery reads the WAL from the last checkpoint.',{boom:{label:'recovering…'},wd:{s:'read'},bf:{s:'idle',sub:'balance=100'},wm:{s:'idle',sub:'empty'}}),
      step('Replay applies the change. The balance is 900 again: nothing committed was lost.',{bf:{s:'ok',sub:'balance=900'},df:{s:'ok',sub:'balance=900'},boom:{label:'✓ recovered',s:'ok'}})])},
    {name:'Crash before COMMIT', steps:start.concat([
      step('Crash before COMMIT. The WAL record never became durable.',{bf:{s:'fail',sub:'lost'},wm:{s:'fail',sub:'lost'},boom:{label:'⚡ CRASH'}}),
      step('Recovery finds no commit for this transaction.',{boom:{label:'recovering…'},wd:{s:'read'},bf:{s:'idle',sub:'balance=100'},wm:{s:'idle',sub:'empty'}}),
      step('The balance stays 100. The client was never told the write succeeded.',{df:{s:'ok'},boom:{label:'✓ consistent',s:'ok'}})])}
  ]});
})();

// 3. MVCC and VACUUM --------------------------------------------------------
animScenes.push({id:'mvcc', title:'MVCC and VACUUM', desc:'Old row versions pile up, then get cleaned.', nodes:[
  E_('ea','ta','v1',{hide:true}),E_('eb','tb','v2',{hide:true}),
  B('ta',100,60,'Reader A',{sub:'idle'}),B('tb',500,60,'Writer B',{sub:'idle'}),
  B('v1',180,190,'Row v1: price 20',{sub:'xmin 100 · xmax —',w:170,h:52,s:'ok'}),
  B('v2',420,190,'Row v2: price 25',{sub:'xmin 101 · xmax —',w:170,h:52,hide:true}),
  B('vac',300,300,'VACUUM',{sub:'waiting',w:130})
], steps:[
  step('One row version exists, created by transaction 100.'),
  step('Reader A starts a REPEATABLE READ transaction and takes a snapshot. It sees v1.',{ta:{s:'read',sub:'snapshot taken'},ea:{hide:false,s:'read'}}),
  step('Writer B updates the price. PostgreSQL does not overwrite: it writes a new version and marks v1 with xmax 101.',{tb:{s:'write',sub:'txn 101'},eb:{hide:false,s:'write'},v2:{hide:false,s:'pending'},v1:{sub:'xmin 100 · xmax 101'}}),
  step('B commits. New transactions see v2. A still sees v1 from its snapshot. Readers and writers did not block each other.',{tb:{s:'ok',sub:'committed'},v2:{s:'ok'},v1:{s:'read'}}),
  step('VACUUM cannot remove v1: A might still read it. Long transactions cause bloat this way.',{vac:{s:'fail',sub:'blocked by A'}}),
  step('Reader A commits. No snapshot needs v1 now: it is a dead tuple.',{ta:{s:'idle',sub:'committed'},ea:{hide:true},v1:{s:'dim',sub:'dead tuple'}}),
  step('VACUUM removes v1. The space can be reused by the table, though the file usually does not shrink.',{vac:{s:'ok',sub:'1 tuple removed'},v1:{label:'free space',sub:'reusable',s:'dim'}})
]});

// 4. Replication and failover -------------------------------------------------
(function(){
  const nodes = [
    E_('e1','cl','pr'),E_('e2','pr','re'),
    B('cl',80,180,'Client'),B('pr',300,80,'Primary',{sub:'orders: 10',w:160}),B('re',490,260,'Replica',{sub:'orders: 10',w:160}),
    D('m',80,125,'11',{s:'write',hide:true}),T('note',300,330,'')
  ];
  animScenes.push({id:'replication', title:'Replication and failover', desc:'Async can lose acknowledged writes. Sync trades latency for safety.', nodes, variants:[
    {name:'Asynchronous', steps:[
      step('Primary and replica agree: 10 orders.'),
      step('The client writes order 11.',{m:{hide:false,x:300,y:135},e1:{s:'write'}}),
      step('The primary commits locally and answers "OK" immediately.',{pr:{s:'ok',sub:'orders: 11'},cl:{s:'ok',sub:'order saved'}}),
      step('The primary fails before the change reaches the replica.',{pr:{s:'fail',sub:'DOWN'},e2:{s:'fail'},e1:{s:'fail'}}),
      step('The replica is promoted. It has only 10 orders.',{re:{label:'New primary',sub:'orders: 10',s:'write'},e2:{hide:true}}),
      step('Order 11 was acknowledged and is now missing. This is your RPO in practice.',{m:{s:'fail',label:'✕'},note:{label:'Acknowledged write LOST',s:'fail'}})]},
    {name:'Synchronous', steps:[
      step('Primary and replica agree: 10 orders.'),
      step('The client writes order 11.',{m:{hide:false,x:300,y:135},e1:{s:'write'}}),
      step('The primary writes WAL but does not answer yet.',{pr:{s:'pending',sub:'waiting for replica'}}),
      step('WAL is shipped to the replica and flushed there.',{m:{x:500,y:205},e2:{s:'write'},re:{s:'ok',sub:'orders: 11 (durable)'}}),
      step('The replica confirms. Now the primary answers "OK". This round trip is the cost of sync.',{pr:{s:'ok',sub:'orders: 11'},cl:{s:'ok',sub:'order saved'}}),
      step('The primary fails.',{pr:{s:'fail',sub:'DOWN'},e1:{s:'fail'},e2:{s:'fail'}}),
      step('The replica is promoted and has order 11. Note: with only one sync replica, losing it would stall all commits.',{re:{label:'New primary'},e2:{hide:true},note:{label:'No acknowledged write lost',s:'ok'}})]}
  ]});
})();

// 5. Raft election ----------------------------------------------------------
(function(){
  const pos = {n1:[300,60],n2:[450,160],n3:[395,300],n4:[205,300],n5:[150,160]};
  const edges = []; ['n2','n4','n5','n1'].forEach(k => edges.push(E_('e3'+k,'n3',k,{hide:true})));
  ['n2','n4','n5'].forEach(k => edges.push(E_('e1'+k,'n1',k)));
  const nodes = edges.concat(Object.entries(pos).map(([k,[x,y]],i) =>
    B(k,x,y,'etcd-'+(i+1),{sub:i?'follower t1':'LEADER t1',s:i?'idle':'ok'})), [T('note',300,180,'')]);
  animScenes.push({id:'raft', title:'Raft election in etcd', desc:'How your Kubernetes control plane picks a new leader.', nodes, steps:[
    step('Five members. etcd-1 leads in term 1 and sends heartbeats.'),
    step('etcd-1 fails. Heartbeats stop.',{n1:{s:'fail',sub:'DOWN'},e1n2:{s:'fail'},e1n4:{s:'fail'},e1n5:{s:'fail'}}),
    step('etcd-3 times out first (timeouts are randomised), starts term 2 and votes for itself.',{n3:{s:'pending',sub:'candidate t2'},note:{label:'votes 1/5'},e1n2:{hide:true},e1n4:{hide:true},e1n5:{hide:true}}),
    step('It asks the others for votes.',{e3n2:{hide:false,s:'read'},e3n4:{hide:false,s:'read'},e3n5:{hide:false,s:'read'}}),
    step('etcd-2 and etcd-4 grant votes: 3 of 5 is a majority.',{n2:{s:'read',sub:'voted t2'},n4:{s:'read',sub:'voted t2'},note:{label:'votes 3/5 ✓',s:'ok'}}),
    step('etcd-3 is leader for term 2 and starts heartbeats.',{n3:{s:'ok',sub:'LEADER t2'},n2:{s:'idle',sub:'follower t2'},n4:{s:'idle',sub:'follower t2'},n5:{sub:'follower t2'},note:{label:''}}),
    step('A write is replicated. It commits once a majority has stored it.',{e3n2:{s:'write'},e3n4:{s:'write'},e3n5:{s:'write'},note:{label:'write committed',s:'ok'}}),
    step('etcd-1 returns, sees term 2 is newer than its own, and steps down. No split brain.',{n1:{s:'idle',sub:'follower t2'},e3n1:{hide:false},note:{label:''}})
  ]});
})();

// 6. B-tree vs LSM ------------------------------------------------------------
animScenes.push({id:'btree-lsm', title:'B-tree vs LSM', desc:'Page splits in place, or append and compact later.', variants:[
  {name:'B-tree page split', nodes:[
    E_('a','root','l1'),E_('b','root','l2'),E_('c','root','l3',{hide:true}),
    B('root',300,70,'[ 30 ]',{sub:'root',w:150}),B('l1',110,230,'10 · 20',{sub:'leaf, max 3 keys',w:140}),
    B('l2',330,230,'30 · 40 · 50',{sub:'leaf FULL',w:150}),B('l3',500,230,'40 · 50',{sub:'new leaf',w:130,hide:true}),
    D('k',300,150,'35',{s:'write',hide:true})
  ], steps:[
    step('Keys are kept sorted in fixed-size pages. Each leaf here holds 3 keys.'),
    step('Insert 35. Walk down from the root: 35 ≥ 30, so go right.',{k:{hide:false},root:{s:'read'},b:{s:'read'}}),
    step('The target leaf is full.',{k:{x:330,y:180},l2:{s:'fail'}}),
    step('The page splits in two.',{l2:{s:'write',label:'30 · 35',sub:'leaf'},l3:{hide:false,s:'write'},k:{hide:true}}),
    step('The separator key 40 moves up into the root. Several pages were rewritten for one insert.',{root:{s:'write',label:'[ 30 | 40 ]'},c:{hide:false,s:'write'}}),
    step('Reads stay cheap: one path from root to leaf.',{root:{s:'ok'},l1:{s:'ok'},l2:{s:'ok'},l3:{s:'ok'}})
  ]},
  {name:'LSM flush and compaction', nodes:[
    E_('f1','mem','s1',{hide:true}),E_('f2','mem','s2',{hide:true}),
    B('mem',300,60,'(empty)',{sub:'memtable (memory), max 3',w:200}),
    B('s1',150,180,'10 · 20 · 40',{sub:'SSTable 1 (disk)',w:170,hide:true}),
    B('s2',450,180,'20* · 30 · 50',{sub:'SSTable 2 (newer)',w:170,hide:true}),
    B('s3',300,300,'10 · 20* · 30 · 40 · 50',{sub:'compacted SSTable',w:250,hide:true})
  ], steps:[
    step('Writes go to an in-memory table (and a commit log for safety). No disk page is rewritten.'),
    step('Write 10, 40, 20. The memtable keeps them sorted.',{mem:{label:'10 · 20 · 40',s:'write'}}),
    step('It is full, so it is flushed to an immutable sorted file.',{s1:{hide:false,s:'ok'},f1:{hide:false,s:'write'},mem:{label:'(empty)',s:'idle'}}),
    step('Write 50, a new value for 20 (shown 20*), and 30.',{mem:{label:'20* · 30 · 50',s:'write'},f1:{hide:true}}),
    step('Flush again. Key 20 now exists in two files; the newer one wins.',{s2:{hide:false,s:'ok'},f2:{hide:false,s:'write'},mem:{label:'(empty)',s:'idle'}}),
    step('A read may check several files. Bloom filters skip files that cannot hold the key.',{f2:{hide:true},s2:{s:'read'}}),
    step('Compaction merges the files and drops the old value of 20. This rewriting is write amplification.',{s3:{hide:false,s:'ok'},s1:{s:'dim'},s2:{s:'dim'}})
  ]}
]});

// 7. Consistent hashing --------------------------------------------------------
(function(){
  const at = (deg,r) => [Math.round(300 + r*Math.sin(deg*Math.PI/180)), Math.round(180 - r*Math.cos(deg*Math.PI/180))];
  const nodes = [T('ring',300,180,'hash ring (clockwise)')];
  const node = (id,deg,label,o) => { const [x,y]=at(deg,150); nodes.push(B(id,x,y,label,Object.assign({w:84,h:38},o))); };
  node('A',0,'Node A'); node('B',120,'Node B'); node('C',240,'Node C'); node('Dn',60,'Node D',{hide:true});
  const keys = [20,50,80,140,175,210,260,300,340];
  const own = d => d < 120 ? 'B' : d < 240 ? 'C' : 'A';
  keys.forEach((d,i) => { const [x,y]=at(d,95); nodes.push(D('k'+i,x,y,own(d),{r:13})); });
  animScenes.push({id:'sharding', title:'Sharding with consistent hashing', desc:'Add a node and move only a few keys. Then meet the hot key.', nodes, steps:[
    step('Nodes and keys are hashed onto a ring. Each key belongs to the next node clockwise (letter on each dot).'),
    step('Add Node D between A and B.',{Dn:{hide:false,s:'write'}}),
    step('Only the keys between A and D change owner: 2 of 9 move. With hash(key) mod N, most keys would move.',{k0:{s:'write',label:'D'},k1:{s:'write',label:'D'}}),
    step('The move finishes. Everything else stayed where it was.',{Dn:{s:'ok'},k0:{s:'ok'},k1:{s:'ok'}}),
    step('A hot key: one celebrity record gets most of the traffic. Its node saturates while others idle.',{k4:{s:'fail',label:'🔥'},C:{s:'fail'},ring:{label:'hot key on Node C'}}),
    step('Hashing cannot fix this. Cache the key, or split it into sub-keys and combine on read.',{k4:{s:'ok',label:'C'},C:{s:'ok'},ring:{label:'cached / key split'}})
  ]});
})();

// 8. HNSW vector search ----------------------------------------------------------
(function(){
  const layers = [[70,[60,300,480],'L2'],[170,[60,160,300,380,480],'L1'],[270,[60,110,160,230,300,345,380,430,480],'L0']];
  const nodes = [];
  layers.forEach(([y,xs,name]) => { xs.slice(1).forEach((x,i) => nodes.push(E_(name+'e'+i,name+'_'+xs[i],name+'_'+x))); });
  layers.forEach(([y,xs,name]) => { nodes.push(T(name,545,y,name)); xs.forEach(x => nodes.push(D(name+'_'+x,x,y,'',{r:10}))); });
  nodes.push(D('q',355,330,'Q',{s:'write'}),T('note',170,330,'find the point nearest to Q'));
  animScenes.push({id:'hnsw', title:'Vector search with HNSW', desc:'Long hops on sparse layers, short hops near the target.', nodes, steps:[
    step('Higher layers have few points and long links. The bottom layer has every vector. Distance here is shown left to right.'),
    step('Start at the entry point on the top layer.',{L2_60:{s:'read'}}),
    step('Greedy hop: the neighbour at the middle is closer to Q.',{L2_300:{s:'read'},L2e0:{s:'read'},L2_60:{s:'dim'}}),
    step('No neighbour on L2 is closer, so drop to L1 at the same point.',{L1_300:{s:'read'}}),
    step('Hop to the right: closer again.',{L1_380:{s:'read'},L1e2:{s:'read'},L1_300:{s:'dim'}}),
    step('Drop to the bottom layer.',{L0_380:{s:'read'}}),
    step('One short hop reaches the nearest vector. Only a few of the points were compared.',{L0_345:{s:'ok',label:'★'},L0e5:{s:'ok'},note:{label:'nearest vector found (approximate)',s:'ok'}})
  ]});
})();
