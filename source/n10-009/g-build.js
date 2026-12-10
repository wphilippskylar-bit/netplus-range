/* Network Builder: build and configure small networks, mission by mission, grouped by N10-009 domain.
   Each mission has a scenario, a parts palette, a board, per-device and per-port settings, automatic checks,
   and an interview debrief. Progress lives in localStorage under np-build:v1. */
(function () {
  var NB = window.NETBUILD = {};
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  var KEY = 'np-build:v1';
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } }
  function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { } }

  // ---------- addressing ----------
  function ip2n(s) { var m = String(s || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; var o = m.slice(1).map(Number); if (o.some(function (x) { return x > 255; })) return null; return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; }
  function n2ip(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  function maskOf(p) { return p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0; }
  function cidr(s) {
    var t = String(s || '').trim(), m = t.match(/^([\d.]+)\s*\/\s*(\d{1,2})$/), ip, p;
    if (m) { ip = ip2n(m[1]); p = +m[2]; }
    else { m = t.match(/^([\d.]+)\s+([\d.]+)$/); if (!m) return null; ip = ip2n(m[1]); var mk = ip2n(m[2]); if (mk === null) return null; p = 0; while (p < 32 && ((mk << p) & 0x80000000)) p++; if (maskOf(p) !== mk) return null; }
    if (ip === null || p > 32) return null;
    var mask = maskOf(p), net = (ip & mask) >>> 0, bc = (net | (~mask >>> 0)) >>> 0;
    return { ip: ip, p: p, net: net, bc: bc, mask: mask, s: n2ip(net) + '/' + p };
  }
  function inNet(n, c) { return n !== null && c && ((n & c.mask) >>> 0) === c.net; }
  function hostOK(c) { return !!c && (c.p >= 31 || (c.ip !== c.net && c.ip !== c.bc)); }
  function hosts(p) { return p >= 31 ? (p === 31 ? 2 : 1) : Math.pow(2, 32 - p) - 2; }
  function overlap(a, b) { return a && b && a.net <= b.bc && b.net <= a.bc; }
  function within(a, outer) { return a && outer && a.net >= outer.net && a.bc <= outer.bc; }
  function vlist(s) { var o = []; String(s || '').split(/[,\s]+/).forEach(function (x) { var m = x.match(/^(\d+)(?:-(\d+))?$/); if (!m) return; var a = +m[1], b = m[2] ? +m[2] : a; for (var i = a; i <= b && i - a < 4096; i++) o.push(i); }); return o; }
  function subifs(s) { var o = []; String(s || '').split(/[;\n]+/).forEach(function (x) { var m = x.trim().match(/^(\d+)\s*[:=]\s*(.+)$/); if (m) o.push({ vlan: +m[1], c: cidr(m[2]) }); }); return o; }
  function routes(s) {
    var o = [];
    String(s || '').split(/\n+/).forEach(function (line) {
      var t = line.trim().replace(/^ip route\s+/i, ''), m;
      if (!t) return;
      m = t.match(/^([\d.]+\s*\/\s*\d+)\s+(?:via\s+)?([\d.]+)(?:\s+(?:ad\s+)?(\d+))?$/i);
      if (m) { o.push({ c: cidr(m[1]), nh: ip2n(m[2]), ad: m[3] ? +m[3] : 1 }); return; }
      m = t.match(/^([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s+(\d+))?$/);
      if (m) o.push({ c: cidr(m[1] + ' ' + m[2]), nh: ip2n(m[3]), ad: m[4] ? +m[4] : 1 });
    });
    return o.filter(function (r) { return r.c && r.nh !== null; });
  }
  function poolRange(s) {
    var t = String(s || '').trim(), m = t.match(/^([\d.]+)\s*(?:-|to)\s*([\d.]+)$/);
    if (m) { var a = ip2n(m[1]), b = ip2n(m[2]); if (a === null || b === null || a > b) return null; return { a: a, b: b }; }
    var c = cidr(t); if (c) return { a: c.p >= 31 ? c.net : c.net + 1, b: c.p >= 31 ? c.bc : c.bc - 1 };
    return null;
  }

  // ---------- parts ----------
  var TYPES = {
    isp: { n: 'Internet / ISP', ab: 'ISP', k: 'wan' }, router: { n: 'Router', ab: 'RTR', k: 'l3' }, firewall: { n: 'Firewall', ab: 'FW', k: 'fw' },
    sw: { n: 'L2 switch', ab: 'SW', k: 'sw' }, l3: { n: 'L3 switch', ab: 'L3', k: 'l3' }, ap: { n: 'Access point', ab: 'AP', k: 'ap' },
    server: { n: 'Server', ab: 'SRV', k: 'srv' }, pc: { n: 'PC', ab: 'PC', k: 'end' }, laptop: { n: 'Laptop', ab: 'LAP', k: 'end' },
    printer: { n: 'Printer', ab: 'PRN', k: 'end' }, phone: { n: 'IP phone', ab: 'TEL', k: 'end' }, camera: { n: 'IP camera', ab: 'CAM', k: 'end' },
    ids: { n: 'IDS / IPS sensor', ab: 'IPS', k: 'fw' }, lb: { n: 'Load balancer', ab: 'LB', k: 'l3' }
  };
  var KC = { wan: '#a78bfa', l3: '#2dd4bf', fw: '#f2555a', sw: '#6aa9ff', ap: '#f5b942', srv: '#3ddc84', end: '#8a9bb0' };
  var MEDIA = ['Cat5e', 'Cat6', 'Cat6a', 'STP (shielded)', 'Multimode fiber (SR)', 'Single-mode fiber (LR)', 'Coax', 'Console (rollover)'];
  var MS = { 'Cat5e': 'Cat5e', 'Cat6': 'Cat6', 'Cat6a': 'Cat6a', 'STP (shielded)': 'STP', 'Multimode fiber (SR)': 'MMF', 'Single-mode fiber (LR)': 'SMF', 'Coax': 'Coax', 'Console (rollover)': 'Console' };
  var ROLES = ['Web', 'Mail', 'Database', 'DNS', 'DHCP', 'File', 'Syslog / SIEM', 'RADIUS', 'NTP', 'Monitoring (SNMP + NetFlow)', 'Backup'];
  var ZONES = ['', 'outside', 'inside', 'dmz', 'mgmt'];
  var MG = [
    { k: 'syslog', l: 'Send syslog to (server name)', t: 'text', ph: 'e.g. SIEM' },
    { k: 'slevel', l: 'Syslog level (logs this and more severe)', t: 'sel', o: ['', '0 Emergency', '1 Alert', '2 Critical', '3 Error', '4 Warning', '5 Notice', '6 Informational', '7 Debug'] },
    { k: 'snmp', l: 'SNMP', t: 'sel', o: ['', 'v1', 'v2c', 'v3'] },
    { k: 'ntp', l: 'NTP server (name)', t: 'text', ph: 'e.g. NTP-1' },
    { k: 'netflow', l: 'Export NetFlow / IPFIX', t: 'chk' },
    { k: 'mgmt', l: 'Management access', t: 'sel', o: ['', 'Telnet', 'SSH', 'HTTP', 'HTTPS', 'SSH + HTTPS'] },
    { k: 'backup', l: 'Nightly config backup', t: 'chk' }
  ];
  var RT = [
    { k: 'proto', l: 'Dynamic routing', t: 'sel', o: ['', 'OSPF', 'EIGRP', 'RIPv2', 'BGP'] },
    { k: 'routes', l: 'Static routes (one per line)', t: 'area', ph: '10.2.0.0/24 via 10.0.0.2\n0.0.0.0/0 via 203.0.113.1\nip route 10.9.0.0 255.255.0.0 10.0.0.2 200' },
    { k: 'fhrp', l: 'First-hop redundancy', t: 'sel', o: ['', 'VRRP', 'HSRP'] },
    { k: 'vip', l: 'Virtual gateway IP', t: 'text', ph: '10.1.0.1' }
  ];
  var SWF = [
    { k: 'vlans', l: 'VLANs created', t: 'text', ph: '10,20,30,99' },
    { k: 'mvlan', l: 'Management VLAN', t: 'text', ph: '99' },
    { k: 'poe', l: 'PoE on access ports', t: 'chk' },
    { k: 'stp', l: 'Spanning tree', t: 'sel', o: ['', 'STP (802.1D)', 'RSTP (802.1w)'] },
    { k: 'bpdu', l: 'BPDU guard on access ports', t: 'chk' },
    { k: 'snoop', l: 'DHCP snooping', t: 'chk' },
    { k: 'dai', l: 'Dynamic ARP inspection', t: 'chk' },
    { k: 'shutUnused', l: 'Shut down unused ports', t: 'chk' },
    { k: 'bh', l: 'Black-hole VLAN for unused ports', t: 'text', ph: '666' },
    { k: 'radius', l: '802.1X RADIUS server (name)', t: 'text', ph: 'e.g. RADIUS' },
    { k: 'qos', l: 'QoS', t: 'sel', o: ['', 'Off', 'Trust phone markings only', 'Prioritise voice (DSCP EF)'] }
  ];
  var HOST = [{ k: 'ip', l: 'IP address / prefix (blank = DHCP)', t: 'text', ph: '192.168.10.20/24' }, { k: 'gw', l: 'Default gateway', t: 'text', ph: '192.168.10.1' }];
  var FIELDS = {
    isp: [],
    router: [{ k: 'dhcp', l: 'DHCP server on', t: 'chk' }, { k: 'pool', l: 'DHCP pool (range or CIDR)', t: 'text', ph: '192.168.10.100-192.168.10.200' }, { k: 'nat', l: 'NAT / PAT to the internet', t: 'chk' }].concat(RT, MG),
    firewall: [{ k: 'rules', l: 'Rules (top to bottom, first match wins, implicit deny)', t: 'rules' }, { k: 'nat', l: 'NAT / PAT to the internet', t: 'chk' }, { k: 'ha', l: 'High availability', t: 'sel', o: ['', 'Active-passive pair', 'Active-active pair'] }].concat(MG),
    sw: SWF.concat(MG),
    l3: SWF.concat([{ k: 'svis', l: 'SVIs (VLAN:gateway)', t: 'area', ph: '10:10.0.10.1/24\n20:10.0.20.1/24' }], RT, MG),
    ap: [{ k: 'ssid', l: 'SSID', t: 'text', ph: 'CORP' }, { k: 'band', l: 'Band', t: 'sel', o: ['', '2.4 GHz', '5 GHz', '6 GHz'] }, { k: 'ch', l: 'Channel', t: 'text', ph: '1, 6, 11 / 36…' },
      { k: 'sec', l: 'Security', t: 'sel', o: ['', 'Open', 'WEP', 'WPA2-Personal', 'WPA3-Personal', 'WPA2-Enterprise', 'WPA3-Enterprise'] }, { k: 'vlan', l: 'VLAN', t: 'text', ph: '50' }, { k: 'iso', l: 'Client isolation', t: 'chk' }],
    server: [{ k: 'role', l: 'Role', t: 'sel', o: [''].concat(ROLES) }].concat(HOST),
    pc: HOST, laptop: HOST, printer: HOST, phone: HOST, camera: HOST,
    ids: [{ k: 'mode', l: 'Mode', t: 'sel', o: ['', 'IDS (passive, on a SPAN port)', 'IPS (inline)'] }],
    lb: [{ k: 'vip', l: 'Virtual IP', t: 'text', ph: '203.0.113.10' }]
  };
  var SWEP = [{ k: 'mode', l: 'Port mode', t: 'sel', o: ['access', 'trunk'] }, { k: 'vlan', l: 'Access VLAN', t: 'text', ph: '10' }, { k: 'allowed', l: 'Trunk: allowed VLANs (blank = all)', t: 'text', ph: '10,20,30,99' },
    { k: 'native', l: 'Trunk: native VLAN (blank = 1)', t: 'text', ph: '999' }, { k: 'duplex', l: 'Speed / duplex', t: 'sel', o: ['auto', 'full', 'half'] }, { k: 'portsec', l: 'Port security (sticky MAC)', t: 'chk' }, { k: 'dot1x', l: '802.1X on this port', t: 'chk' }, { k: 'voice', l: 'Voice VLAN', t: 'text', ph: '30' }];
  var RTEP = [{ k: 'ip', l: 'Interface IP / prefix', t: 'text', ph: '10.0.0.1/30' }, { k: 'subifs', l: 'Subinterfaces (VLAN:IP/prefix)', t: 'area', ph: '10:10.0.10.1/24\n20:10.0.20.1/24' }, { k: 'zone', l: 'Security zone', t: 'sel', o: ZONES }, { k: 'duplex', l: 'Speed / duplex', t: 'sel', o: ['auto', 'full', 'half'] }];
  var EPF = { sw: SWEP, l3: SWEP, router: RTEP.filter(function (f) { return f.k !== 'zone'; }), firewall: RTEP.filter(function (f) { return f.k !== 'subifs'; }), server: [{ k: 'duplex', l: 'NIC speed / duplex', t: 'sel', o: ['auto', 'full', 'half'] }], pc: [{ k: 'duplex', l: 'NIC speed / duplex', t: 'sel', o: ['auto', 'full', 'half'] }] };

  // ---------- check helpers ----------
  function H(N) {
    var h = {};
    h.all = function (t) { var ts = [].concat(t); return N.d.filter(function (d) { return ts.indexOf(d.t) >= 0; }); };
    h.dev = function (name) { var n = String(name || '').trim().toLowerCase(); return N.d.filter(function (d) { return d.name.toLowerCase() === n; })[0] || null; };
    h.links = function (d) { return N.l.filter(function (l) { return l.a === d.id || l.b === d.id; }); };
    h.peer = function (l, d) { var id = l.a === d.id ? l.b : l.a; return N.d.filter(function (x) { return x.id === id; })[0]; };
    h.ep = function (l, d) { return (l.e && l.e[d.id]) || {}; };
    h.between = function (a, b) { return a && b ? N.l.filter(function (l) { return (l.a === a.id && l.b === b.id) || (l.a === b.id && l.b === a.id); }) : []; };
    h.reach = function (a, b, skip) {
      if (!a || !b) return false; var seen = {}, q = [a.id]; seen[a.id] = 1;
      while (q.length) { var id = q.shift(); if (id === b.id) return true; var d = N.d.filter(function (x) { return x.id === id; })[0]; if (d !== a && skip && skip(d)) continue;
        h.links(d).forEach(function (l) { var p = h.peer(l, d); if (p && !seen[p.id]) { seen[p.id] = 1; q.push(p.id); } }); }
      return false;
    };
    h.isSw = function (d) { return d && (d.t === 'sw' || d.t === 'l3'); };
    h.port = function (d) { // the switch port an end device plugs into
      var l = h.links(d).filter(function (l) { return h.isSw(h.peer(l, d)); })[0]; if (!l) return null;
      var sw = h.peer(l, d), e = h.ep(l, sw);
      return { sw: sw, l: l, e: e, mode: e.mode || 'access', vlan: +(e.vlan || 1) };
    };
    h.trunk = function (l) { var A = N.d.filter(function (x) { return x.id === l.a; })[0], B = N.d.filter(function (x) { return x.id === l.b; })[0]; return { A: A, B: B, ea: h.ep(l, A), eb: h.ep(l, B) }; };
    h.allowed = function (e) { return e.allowed && String(e.allowed).trim() ? vlist(e.allowed) : null; };
    h.native = function (e) { return +(String(e.native || '').trim() || 1); };
    h.zoneOf = function (d, fw) {
      var seen = {}, q = [d]; seen[d.id] = 1;
      while (q.length) { var x = q.shift(), ls = h.links(x);
        for (var i = 0; i < ls.length; i++) { var p = h.peer(ls[i], x); if (!p) continue; if (p === fw) return h.ep(ls[i], fw).zone || ''; if (!seen[p.id] && p.t !== 'firewall') { seen[p.id] = 1; q.push(p); } } }
      return null;
    };
    h.fw = function (fw, s, d, port) {
      var rules = (fw.c.rules || []);
      for (var i = 0; i < rules.length; i++) { var r = rules[i];
        if ((r.s || 'any') !== 'any' && r.s !== s) continue; if ((r.d || 'any') !== 'any' && r.d !== d) continue;
        var ps = String(r.p || 'any').trim().toLowerCase();
        if (ps !== 'any' && ps !== '' && vlist(ps).indexOf(port) < 0) continue;
        return r.a === 'allow'; }
      return false;
    };
    h.cidr = cidr; h.ip2n = ip2n; h.inNet = inNet; h.hostOK = hostOK; h.hosts = hosts; h.overlap = overlap; h.within = within; h.vlist = vlist; h.subifs = subifs; h.routes = routes; h.pool = poolRange;
    h.yes = function (v) { return !!v; };
    h.n = function (d) { return d ? d.name : '?'; };
    return h;
  }
  function C(t, ok, hint, opt) { return { t: t, ok: !!ok, hint: hint || '', opt: !!opt }; }

  // ---------- missions ----------
  function D(id, t, name, x, y, c) { return { id: id, t: t, name: name, x: x, y: y, fixed: true, c: c || {} }; }
  function L(id, a, b, m, note, e) { return { id: id, a: a, b: b, m: m || '', note: note || '', fixed: true, e: e || {} }; }
  var M = [];

  M.push({ id: 'd1-office', dom: 1, obj: ['1.7', '3.4', '1.2'], title: 'Day one: small office', time: '~10 min',
    brief: '<p><b>Redbud Dental</b> is moving into a new suite: six staff PCs, one printer, one internet line. Put everything on <code>192.168.10.0/24</code>. The router hands out addresses, and the printer keeps the same address forever.</p>',
    goals: ['Router between the ISP and the office', 'Six PCs and the printer on switches', 'Router LAN address in 192.168.10.0/24', 'DHCP pool that leaves room for static gear', 'NAT on', 'Printer: static, outside the pool'],
    palette: { router: 1, sw: 2, pc: 6, printer: 1 },
    fields: { router: ['dhcp', 'pool', 'nat'], pc: ['ip', 'gw'], printer: ['ip', 'gw'] }, epf: { router: ['ip'], sw: [] },
    start: { d: [D('isp', 'isp', 'ISP', 0, 3)], l: [] },
    check: function (N, h) {
      var isp = h.dev('ISP'), r = h.all('router')[0], pcs = h.all('pc'), prn = h.all('printer')[0], out = [];
      out.push(C('A router connects to the ISP', r && h.between(r, isp).length, 'Add a router, press Connect, tap the router then the ISP.'));
      var ends = pcs.concat(prn ? [prn] : []);
      out.push(C('All 6 PCs and the printer reach the ISP through the router', pcs.length === 6 && prn && ends.every(function (d) { return h.reach(d, isp) && !h.reach(d, isp, function (x) { return x === r; }); }), 'Every PC and the printer plug into a switch; the switch plugs into the router.'));
      var lan = r ? h.links(r).filter(function (l) { return h.peer(l, r) !== isp; }) : [], gw = null;
      lan.forEach(function (l) { var c = cidr(h.ep(l, r).ip); if (c && c.net === ip2n('192.168.10.0') && c.p === 24 && hostOK(c)) gw = c; });
      out.push(C('Router LAN interface has a usable address in 192.168.10.0/24', gw, 'Select the router-to-switch link and set the router side, e.g. 192.168.10.1/24.'));
      var pr = r && poolRange(r.c.pool), sub = cidr('192.168.10.0/24');
      out.push(C('DHCP is on, and the pool sits inside 192.168.10.0/24 without the gateway', r && r.c.dhcp && pr && inNet(pr.a, sub) && inNet(pr.b, sub) && pr.a > sub.net && pr.b < sub.bc && (!gw || gw.ip < pr.a || gw.ip > pr.b), 'Router → DHCP on, pool like 192.168.10.100-192.168.10.200.'));
      out.push(C('NAT (PAT) is on, so private addresses can reach the internet', r && r.c.nat, 'RFC 1918 addresses are not routed on the internet. The router translates them.'));
      out.push(C('PCs are left on DHCP (no static IP typed)', pcs.length && pcs.every(function (p) { return !String(p.c.ip || '').trim(); }), 'Leave the PC IP blank.'));
      var pc = prn && cidr(prn.c.ip);
      out.push(C('Printer: static IP in the subnet, outside the pool, gateway = the router', pc && inNet(pc.ip, sub) && hostOK(pc) && pc.p === 24 && (!pr || pc.ip < pr.a || pc.ip > pr.b) && gw && ip2n(prn.c.gw) === gw.ip && pc.ip !== gw.ip, 'e.g. 192.168.10.20/24 with gateway 192.168.10.1.'));
      out.push(C('Stretch: Cat6 or better on every link', N.l.length && N.l.every(function (l) { return /Cat6|STP/.test(l.m); }), 'Select each link and pick Cat6 or Cat6a.', true));
      out.push(C('Stretch: the pool leaves at least 20 addresses free for static devices', pr && (253 - (pr.b - pr.a + 1)) >= 20, 'Shrink the pool, e.g. .100-.200.', true));
      return out;
    },
    debrief: { q: [['A PC boots on this network. Walk me through how it gets online.', 'DHCP DORA on UDP 67/68: Discover (broadcast), Offer, Request, Ack. It gets IP, mask, gateway and DNS. To reach the internet it ARPs for the gateway MAC, sends to the router, and the router PATs 192.168.10.x to the public IP. Names resolve through DNS on 53.'],
      ['Why does the printer get a static or reserved address?', 'Every PC\'s print queue points at that IP. If DHCP moved it, printing breaks everywhere. Use a static IP outside the pool, or a DHCP reservation tied to its MAC.'],
      ['A user shows 169.254.x.x. What do you check?', 'APIPA means no DHCP answer. Check link lights and cable, the switch port and its VLAN, whether the DHCP service is up, whether the pool is exhausted, and the relay (ip helper-address) if DHCP lives on another subnet.']],
      trap: ['169.254.0.0/16 (APIPA) means DHCP failed, not DNS.', 'The default gateway must be inside the host\'s own subnet.', 'PAT (many-to-one, by port) is what a SOHO router does; static NAT is one-to-one.'] } });

  M.push({ id: 'd1-vlsm', dom: 1, obj: ['1.7'], title: 'Carve the /24 (VLSM)', time: '~8 min',
    brief: '<p>A new branch gets <code>10.20.30.0/24</code>. Sales needs <b>100 hosts</b>, Engineering <b>50</b>, Management <b>20</b>, and the WAN link to HQ needs <b>2</b>. Size each subnet, largest first, and give R1 a usable address in each. Select each link and set R1\'s side.</p>',
    goals: ['Each subnet fits its hosts', 'All inside 10.20.30.0/24', 'No overlaps', 'R1 gets a usable address in each'],
    palette: {}, fields: {}, epf: { router: ['ip'], sw: [] }, noAdd: true,
    start: { d: [D('r1', 'router', 'R1', 5, 3), D('s1', 'sw', 'SW-SALES', 2, 1), D('s2', 'sw', 'SW-ENG', 2, 5), D('s3', 'sw', 'SW-MGMT', 8, 5), D('hq', 'router', 'HQ', 9, 1)],
      l: [L('l1', 'r1', 's1', 'Cat6', 'Sales · 100 hosts'), L('l2', 'r1', 's2', 'Cat6', 'Eng · 50 hosts'), L('l3', 'r1', 's3', 'Cat6', 'Mgmt · 20 hosts'), L('l4', 'r1', 'hq', 'Single-mode fiber (LR)', 'WAN · 2 hosts')] },
    check: function (N, h) {
      var r = h.dev('R1'), blk = cidr('10.20.30.0/24'), need = { l1: 100, l2: 50, l3: 20, l4: 2 }, nm = { l1: 'Sales', l2: 'Engineering', l3: 'Management', l4: 'WAN' }, best = { l1: 25, l2: 26, l3: 27, l4: 30 }, cs = {}, out = [];
      ['l1', 'l2', 'l3', 'l4'].forEach(function (id) {
        var l = N.l.filter(function (x) { return x.id === id; })[0], c = cidr(h.ep(l, r).ip); cs[id] = c;
        out.push(C(nm[id] + ': R1 has a usable address in a subnet with room for ' + need[id] + ' hosts', c && within(c, blk) && hostOK(c) && hosts(c.p) >= need[id], 'Hosts = 2^(32 − prefix) − 2. ' + need[id] + ' hosts needs a /' + best[id] + ' or bigger.'));
      });
      var ok = true, k = Object.keys(cs); for (var i = 0; i < k.length; i++) for (var j = i + 1; j < k.length; j++) if (!cs[k[i]] || !cs[k[j]] || overlap(cs[k[i]], cs[k[j]])) ok = false;
      out.push(C('No two subnets overlap', ok, 'Largest first: Sales .0/25, Eng .128/26, Mgmt .192/27, WAN .224/30.'));
      out.push(C('Stretch: every subnet is the smallest size that fits', k.every(function (id) { return cs[id] && cs[id].p === best[id]; }), '/25, /26, /27, /30.', true));
      var l4 = N.l.filter(function (x) { return x.id === 'l4'; })[0], hqc = cidr(h.ep(l4, h.dev('HQ')).ip);
      out.push(C('Stretch: HQ\'s end of the WAN link is in the same subnet, different address', hqc && cs.l4 && hqc.net === cs.l4.net && hqc.p === cs.l4.p && hqc.ip !== cs.l4.ip && hostOK(hqc), 'Select the WAN link and set the HQ side, e.g. .226/30.', true));
      return out;
    },
    debrief: { q: [['Why allocate the largest subnet first?', 'Big blocks need big aligned boundaries. Placing them first keeps every subnet on a clean multiple of its block size and leaves one contiguous chunk for growth.'],
      ['How many usable hosts in a /27, and what is the block size?', '30 usable (32 − 2). Block size 32 in the last octet: .0, .32, .64 …'],
      ['What would you hand back for growth?', 'After .0/25, .128/26, .192/27 and .224/30, everything from .228 to .255 is free: room for another /30 and a /28.']],
      trap: ['Usable hosts = 2^h − 2. The network and broadcast addresses are not usable.', 'An address ending in .255 can be a valid host in a big subnet; check the boundaries.', 'The exam wants /30 for point-to-point links; /31 is real-world.'] } });

  M.push({ id: 'd1-media', dom: 1, obj: ['1.5', '2.4'], title: 'Pick the cable', time: '~6 min',
    brief: '<p>Facilities wants a cable for every run on the board. Each link is labelled with where it goes and how far. Select each link and pick the medium that works, and the cheapest one that does.</p>',
    goals: ['Every run gets a medium that works for its distance, speed and environment'], palette: {}, fields: {}, epf: {}, noAdd: true,
    start: { d: [D('c', 'l3', 'CORE-A', 4, 3), D('b', 'sw', 'SW-B', 10, 1), D('i', 'sw', 'IDF-3', 4, 0), D('s', 'server', 'SRV-1', 1, 5), D('h', 'sw', 'SW-SHOP', 8, 5), D('w', 'pc', 'PC-WELD', 11, 6), D('lp', 'laptop', 'LAPTOP', 1, 2), D('p', 'pc', 'PC-12', 7, 0)],
      l: [L('a', 'c', 'b', '', 'Bldg A → Bldg B · 1.8 km'), L('b2', 'c', 'i', '', 'MDF → 3rd-floor IDF · 220 m · 10 Gbps'), L('c2', 'c', 's', '', 'Server rack · 3 m · 10 Gbps'), L('d2', 'h', 'w', '', 'Next to the welders · 60 m'),
        L('e2', 'lp', 'c', '', 'Configure the new core (no IP yet)'), L('f2', 'i', 'p', '', 'Office desk · 45 m · 1 Gbps'), L('g2', 'c', 'h', '', 'MDF → shop · 140 m')] },
    check: function (N, h) {
      function m(id) { return N.l.filter(function (x) { return x.id === id; })[0].m; }
      var fib = /fiber/;
      return [C('Bldg A → B, 1.8 km: single-mode fiber', /Single-mode/.test(m('a')), 'Copper stops at 100 m; multimode at a few hundred metres. Kilometres = single-mode (LR, 1310 nm).'),
        C('MDF → IDF, 220 m at 10 Gbps: fiber', fib.test(m('b2')), 'Past 100 m, copper is out.'),
        C('Server rack, 3 m at 10 Gbps: Cat6a, Cat6 or fiber', /Cat6|fiber/.test(m('c2')), 'Cat6 does 10 Gbps to ~55 m; Cat6a to 100 m.'),
        C('Next to welders: shielded twisted pair', /STP/.test(m('d2')), 'EMI from welders and motors → STP (or fiber).'),
        C('Configure a new core with no IP: console (rollover) cable', /Console/.test(m('e2')), 'No IP yet means no SSH; you need the console port.'),
        C('Office desk, 45 m at 1 Gbps: Cat5e or better copper', /Cat5e|Cat6|STP/.test(m('f2')), 'Cat5e is the cheapest cable rated for 1 Gbps.'),
        C('MDF → shop, 140 m: fiber (copper tops out at 100 m)', fib.test(m('g2')), 'The 100 m limit includes patch cords.'),
        C('Stretch: multimode (cheaper optics) on the 220 m IDF uplink', /Multimode/.test(m('b2')), 'SR multimode covers in-building runs like this.', true),
        C('Stretch: multimode on the 140 m shop run too', /Multimode/.test(m('g2')), 'Single-mode works but costs more for no gain here.', true)];
    },
    debrief: { q: [['Why not Cat6 for the 140 m run to the shop?', 'Twisted pair is specified to 100 m, patch cords included. Past that you get attenuation and errors. Use fiber, or put a switch in the middle.'],
      ['Multimode vs single-mode, in one breath?', 'Multimode: wider core, 850 nm SR optics, cheaper, a few hundred metres. Single-mode: tiny core, 1310/1550 nm LR optics, kilometres. Both ends must match.'],
      ['When does someone reach for a console cable?', 'Out-of-band setup or recovery: a new device with no IP, a lost password, a broken config that locked out SSH.']],
      trap: ['EMI never affects fiber.', 'A fiber link that dies after an SFP swap = transceiver mismatch.', 'Cat6 only does 10 Gbps to about 55 m; Cat6a does 100 m.'] } });

  M.push({ id: 'd2-vlans', dom: 2, obj: ['2.2', '2.1'], title: 'VLANs, trunks and router-on-a-stick', time: '~15 min',
    brief: '<p>Two floors, one router port. Put Sales in <b>VLAN 10</b> (10.0.10.0/24), Engineering in <b>VLAN 20</b> (10.0.20.0/24), the phone in <b>VLAN 30</b> (10.0.30.0/24), and keep <b>VLAN 99</b> for management.</p><p>Connect SW1 to SW2 and R1 to SW1 yourself. Then select each link and set the switch ports: access or trunk, VLANs, native VLAN. R1 routes between VLANs with one subinterface per VLAN on its trunk.</p>',
    goals: ['VLANs exist on both switches', 'Access ports in the right VLANs', 'SW1–SW2 trunk carries every VLAN, native matches', 'R1 on a trunk with a subinterface gateway per VLAN'],
    palette: {}, noAdd: true, fields: { sw: ['vlans', 'mvlan'], router: [] }, epf: { sw: ['mode', 'vlan', 'allowed', 'native'], router: ['subifs'] },
    start: { d: [D('r1', 'router', 'R1', 2, 0), D('s1', 'sw', 'SW1', 2, 3), D('s2', 'sw', 'SW2', 9, 3), D('a1', 'pc', 'SALES-1', 0, 6), D('e1', 'pc', 'ENG-1', 2, 6), D('t1', 'phone', 'PHONE-1', 4, 6), D('a2', 'pc', 'SALES-2', 8, 6), D('e2', 'pc', 'ENG-2', 10, 6)],
      l: [L('la1', 's1', 'a1', 'Cat6'), L('le1', 's1', 'e1', 'Cat6'), L('lt1', 's1', 't1', 'Cat6'), L('la2', 's2', 'a2', 'Cat6'), L('le2', 's2', 'e2', 'Cat6')] },
    check: function (N, h) {
      var s1 = h.dev('SW1'), s2 = h.dev('SW2'), r1 = h.dev('R1'), out = [], want = { 'SALES-1': 10, 'SALES-2': 10, 'ENG-1': 20, 'ENG-2': 20, 'PHONE-1': 30 };
      out.push(C('Both switches have VLANs 10, 20, 30 and 99 created', [s1, s2].every(function (s) { var v = vlist(s.c.vlans); return [10, 20, 30, 99].every(function (x) { return v.indexOf(x) >= 0; }); }), 'Select each switch: VLANs created = 10,20,30,99.'));
      out.push(C('Sales on access VLAN 10, Engineering on 20, the phone on 30', Object.keys(want).every(function (n) { var p = h.port(h.dev(n)); return p && p.mode === 'access' && p.vlan === want[n]; }), 'Select each PC/phone link and set the switch side: access, VLAN.'));
      var tl = h.between(s1, s2), t = tl[0] && h.trunk(tl[0]);
      out.push(C('SW1 and SW2 are connected by a trunk (both ends set to trunk)', t && t.ea.mode === 'trunk' && t.eb.mode === 'trunk', 'Connect SW1 to SW2, then set both ends to trunk.'));
      function carries(e) { var a = h.allowed(e); return !a || [10, 20, 30, 99].every(function (x) { return a.indexOf(x) >= 0; }); }
      out.push(C('That trunk carries 10, 20, 30 and 99 on both ends', t && carries(t.ea) && carries(t.eb), 'Allowed VLANs blank means all; if you list them, list all four.'));
      var trunks = N.l.filter(function (l) { var x = h.trunk(l); return (h.isSw(x.A) && x.ea.mode === 'trunk') || (h.isSw(x.B) && x.eb.mode === 'trunk'); });
      out.push(C('Native VLAN matches on both ends of the switch-to-switch trunk', t && h.native(t.ea) === h.native(t.eb), 'A mismatch leaks traffic between VLANs and CDP logs NATIVE_VLAN_MISMATCH.'));
      var rl = r1 && h.links(r1).filter(function (l) { return h.isSw(h.peer(l, r1)); })[0];
      out.push(C('R1 plugs into a switch port set to trunk', rl && h.ep(rl, h.peer(rl, r1)).mode === 'trunk', 'Connect R1 to SW1; set the SW1 side to trunk.'));
      var si = rl ? subifs(h.ep(rl, r1).subifs) : [], nets = { 10: '10.0.10.0/24', 20: '10.0.20.0/24', 30: '10.0.30.0/24' };
      out.push(C('R1 has a subinterface for VLANs 10, 20 and 30, each a usable gateway in its own subnet', [10, 20, 30].every(function (v) { var s = si.filter(function (x) { return x.vlan === v; })[0], n = cidr(nets[v]); return s && s.c && s.c.p === 24 && s.c.net === n.net && hostOK(s.c); }), 'Select the R1–SW1 link. R1 side: 10:10.0.10.1/24, 20:10.0.20.1/24, 30:10.0.30.1/24'));
      out.push(C('Stretch: native VLAN is an unused VLAN (not 1, not 10/20/30/99) on every trunk', trunks.length && trunks.every(function (l) { var x = h.trunk(l); return [x.ea, x.eb].every(function (e, i) { var d = i ? x.B : x.A; if (!h.isSw(d)) return true; var n = h.native(e); return n !== 1 && [10, 20, 30, 99].indexOf(n) < 0; }); }), 'e.g. native 999 on both ends. Stops double-tagging VLAN hopping.', true));
      out.push(C('Stretch: trunks are pruned to exactly 10, 20, 30, 99', trunks.length && trunks.every(function (l) { var x = h.trunk(l); return [x.ea, x.eb].every(function (e, i) { var d = i ? x.B : x.A; if (!h.isSw(d)) return true; var a = h.allowed(e); return a && a.length === 4 && [10, 20, 30, 99].every(function (v) { return a.indexOf(v) >= 0; }); }); }), 'Allowed VLANs: 10,20,30,99.', true));
      return out;
    },
    debrief: { q: [['Access port vs trunk port?', 'An access port carries one VLAN, untagged (plus an optional voice VLAN). A trunk carries many VLANs between switches or to a router, each frame tagged with 802.1Q.'],
      ['What does 802.1Q add to a frame?', 'A 4-byte tag after the source MAC: a 12-bit VLAN ID (1–4094) and 3 priority bits (CoS) for QoS.'],
      ['What is the native VLAN, and why change it?', 'The one VLAN a trunk sends untagged. Both ends must match. Moving it to an unused VLAN shuts down double-tagging VLAN hopping.'],
      ['Router-on-a-stick or a Layer 3 switch?', 'Router-on-a-stick: one trunk, one subinterface per VLAN. Cheap, but every inter-VLAN packet crosses one link. A Layer 3 switch routes in hardware with SVIs and scales better.']],
      trap: ['802.1Q = VLAN tagging. 802.1X = port authentication.', 'A real IP phone uses a voice VLAN on the same port as the PC behind it.', 'VLANs separate broadcast domains; you need a router or L3 switch to go between them.'] } });

  M.push({ id: 'd2-wifi', dom: 2, obj: ['2.3', '4.3'], title: 'Wireless for the floor', time: '~10 min',
    brief: '<p>AP-1, AP-2 and AP-3 sit in a row down one hallway, so each overlaps its neighbour. AP-CONF covers a 40-seat conference room. AP-GUEST covers the lobby for visitors. Staff log in with their own accounts through the RADIUS server.</p>',
    goals: ['Power the APs', 'Hallway on 2.4 GHz with no co-channel neighbours', 'Conference room on 5 GHz', 'Staff on one SSID with Enterprise auth', 'Guests isolated'],
    palette: {}, noAdd: true, fields: { sw: ['vlans', 'poe', 'radius'], ap: ['ssid', 'band', 'ch', 'sec', 'vlan', 'iso'] }, epf: {},
    start: { d: [D('sw', 'sw', 'SW1', 5, 4), D('rad', 'server', 'RADIUS', 9, 6, { role: 'RADIUS' }), D('a1', 'ap', 'AP-1', 1, 1), D('a2', 'ap', 'AP-2', 4, 1), D('a3', 'ap', 'AP-3', 7, 1), D('ac', 'ap', 'AP-CONF', 10, 2), D('ag', 'ap', 'AP-GUEST', 1, 5)],
      l: [L('l1', 'sw', 'a1', 'Cat6'), L('l2', 'sw', 'a2', 'Cat6'), L('l3', 'sw', 'a3', 'Cat6'), L('l4', 'sw', 'ac', 'Cat6a'), L('l5', 'sw', 'ag', 'Cat6'), L('l6', 'sw', 'rad', 'Cat6')] },
    check: function (N, h) {
      var sw = h.dev('SW1'), a = ['AP-1', 'AP-2', 'AP-3'].map(h.dev), ac = h.dev('AP-CONF'), ag = h.dev('AP-GUEST'), staff = a.concat([ac]);
      var ch = a.map(function (x) { return +String(x.c.ch || '').trim(); }), five = [36, 40, 44, 48, 52, 56, 60, 64, 100, 104, 108, 112, 116, 120, 124, 128, 132, 136, 140, 144, 149, 153, 157, 161, 165];
      var ent = function (x) { return /Enterprise/.test(x.c.sec || ''); };
      return [C('Every AP gets power: PoE is on at SW1', sw.c.poe, 'Select SW1 → PoE on access ports.'),
        C('Hallway APs are on 2.4 GHz using channels 1, 6 or 11', a.every(function (x, i) { return x.c.band === '2.4 GHz' && [1, 6, 11].indexOf(ch[i]) >= 0; }), 'Only 1, 6 and 11 do not overlap on 2.4 GHz.'),
        C('Neighbouring hallway APs never share a channel', ch[0] !== ch[1] && ch[1] !== ch[2], 'AP-1 and AP-2 overlap; so do AP-2 and AP-3. Try 1 / 6 / 11.'),
        C('Conference room AP is on 5 GHz with a valid channel', ac.c.band === '5 GHz' && five.indexOf(+String(ac.c.ch || '').trim()) >= 0, '40 people need capacity: 5 GHz, e.g. channel 36 or 149.'),
        C('Staff APs share one SSID with WPA2/WPA3-Enterprise', staff.every(function (x) { return String(x.c.ssid || '').trim() && x.c.ssid.trim().toLowerCase() === String(staff[0].c.ssid || '').trim().toLowerCase() && ent(x); }), 'Same SSID on all four (one ESS, so people roam) and Enterprise security.'),
        C('SW1 sends 802.1X to the RADIUS server', String(sw.c.radius || '').trim().toLowerCase() === 'radius', 'SW1 → 802.1X RADIUS server = RADIUS.'),
        C('Guest AP: its own SSID, WPA2/WPA3-Personal, client isolation, its own VLAN', ag.c.ssid && ag.c.ssid.trim().toLowerCase() !== String(staff[0].c.ssid || '').trim().toLowerCase() && /Personal/.test(ag.c.sec || '') && ag.c.iso && String(ag.c.vlan || '').trim() && staff.every(function (x) { return String(x.c.vlan || '').trim() !== ag.c.vlan.trim(); }), 'Guests never share the staff VLAN, and isolation stops guests seeing each other.'),
        C('Stretch: WPA3 everywhere (WPA3-Enterprise staff, WPA3-Personal guests)', staff.every(function (x) { return x.c.sec === 'WPA3-Enterprise'; }) && ag.c.sec === 'WPA3-Personal', 'WPA3-Personal uses SAE: no offline dictionary attacks on the passphrase.', true),
        C('Stretch: conference AP avoids DFS channels (36–48 or 149–165)', [36, 40, 44, 48, 149, 153, 157, 161, 165].indexOf(+String(ac.c.ch || '').trim()) >= 0, 'DFS channels (52–144) must vacate when radar appears (802.11h).', true)];
    },
    debrief: { q: [['Why 1, 6 and 11?', 'A 2.4 GHz channel is about 22 MHz wide but channels are 5 MHz apart, so only 1, 6 and 11 avoid overlapping each other. Neighbours on the same channel cause co-channel interference.'],
      ['Why Enterprise for staff instead of one shared password?', 'Each person logs in with their own account through RADIUS (802.1X/EAP). You can disable one user without changing a password for everyone, and you get per-user logs.'],
      ['How do clients roam between APs?', 'Same SSID across APs (an ESS) with 15–20% overlap. The client decides when to move; 802.11r/k/v speed it up.']],
      trap: ['802.11ac is 5 GHz only; 802.11n and ax use both bands.', 'Band steering is a feature, not a band.', 'WPA2-Personal = a pre-shared key; WPA2-Enterprise = 802.1X with RADIUS.'] } });

  M.push({ id: 'd2-routing', dom: 2, obj: ['2.1'], title: 'Two sites, one network', time: '~12 min',
    brief: '<p>HQ (10.1.0.0/24) and a branch (10.2.0.0/24) are joined by a WAN link, <code>10.0.0.0/30</code>. HQ\'s router also faces the ISP on <code>203.0.113.0/30</code>; the ISP is <code>203.0.113.1</code>. Make both LANs reach each other and the internet.</p><p>Set interface IPs on each link (router side). Add routes: a dynamic protocol on both routers, or static lines like <code>10.2.0.0/24 via 10.0.0.2</code> (Cisco <code>ip route</code> syntax works too).</p>',
    goals: ['Interface IPs on every router link', 'HQ default route to the ISP', 'Routes both ways between the sites', 'Branch reaches the internet through HQ', 'NAT at the edge'],
    palette: {}, noAdd: true, fields: { router: ['nat', 'proto', 'routes'] }, epf: { router: ['ip'], sw: [] },
    start: { d: [D('isp', 'isp', 'ISP', 0, 0), D('rh', 'router', 'R-HQ', 3, 2), D('rb', 'router', 'R-BR', 9, 2), D('sh', 'sw', 'SW-HQ', 3, 5), D('sb', 'sw', 'SW-BR', 9, 5), D('ph', 'pc', 'HQ-PC', 1, 6), D('pb', 'pc', 'BR-PC', 11, 6)],
      l: [L('li', 'isp', 'rh', 'Single-mode fiber (LR)', '203.0.113.0/30'), L('lw', 'rh', 'rb', 'Single-mode fiber (LR)', 'WAN 10.0.0.0/30'), L('lh', 'rh', 'sh', 'Cat6', 'HQ LAN 10.1.0.0/24'), L('lb', 'rb', 'sb', 'Cat6', 'Branch LAN 10.2.0.0/24'), L('p1', 'sh', 'ph', 'Cat6'), L('p2', 'sb', 'pb', 'Cat6')] },
    check: function (N, h) {
      var rh = h.dev('R-HQ'), rb = h.dev('R-BR');
      function lk(id) { return N.l.filter(function (x) { return x.id === id; })[0]; }
      function ipOn(id, d) { return cidr(h.ep(lk(id), d).ip); }
      var wa = ipOn('lw', rh), wb = ipOn('lw', rb), w = cidr('10.0.0.0/30'), ih = ipOn('li', rh), pub = cidr('203.0.113.0/30');
      var lh = ipOn('lh', rh), lb = ipOn('lb', rb), H1 = cidr('10.1.0.0/24'), B1 = cidr('10.2.0.0/24');
      var dyn = ['OSPF', 'EIGRP', 'RIPv2'].indexOf(rh.c.proto) >= 0 && rh.c.proto === rb.c.proto;
      function exact(r, net, nh) { return routes(r.c.routes).some(function (x) { return x.c.net === net.net && x.c.p === net.p && x.nh === nh; }); }
      var dflt = cidr('0.0.0.0/0');
      return [C('WAN: both routers have different usable addresses in 10.0.0.0/30', wa && wb && within(wa, w) && within(wb, w) && wa.p === 30 && wb.p === 30 && hostOK(wa) && hostOK(wb) && wa.ip !== wb.ip, 'e.g. R-HQ 10.0.0.1/30, R-BR 10.0.0.2/30.'),
        C('LAN gateways: R-HQ in 10.1.0.0/24, R-BR in 10.2.0.0/24', lh && lb && lh.p === 24 && lb.p === 24 && within(lh, H1) && within(lb, B1) && hostOK(lh) && hostOK(lb), 'e.g. 10.1.0.1/24 and 10.2.0.1/24.'),
        C('R-HQ faces the ISP on 203.0.113.0/30 and has a default route to 203.0.113.1', ih && ih.p === 30 && within(ih, pub) && hostOK(ih) && ih.ip !== ip2n('203.0.113.1') && exact(rh, dflt, ip2n('203.0.113.1')), 'ISP link: 203.0.113.2/30. Route: 0.0.0.0/0 via 203.0.113.1'),
        C('HQ knows the way to the branch LAN', dyn || (wb && exact(rh, B1, wb.ip)), 'Same dynamic protocol on both, or on R-HQ: 10.2.0.0/24 via (R-BR\'s WAN IP).'),
        C('The branch knows the way back to HQ (the return path)', dyn || (wa && (exact(rb, H1, wa.ip) || exact(rb, dflt, wa.ip))), 'Routing is per direction. R-BR needs 10.1.0.0/24 (or a default) via R-HQ\'s WAN IP.'),
        C('The branch has a default route via R-HQ (internet goes out through HQ)', wa && exact(rb, dflt, wa.ip), 'On R-BR: 0.0.0.0/0 via (R-HQ\'s WAN IP).'),
        C('NAT is on R-HQ (the edge), not the branch', rh.c.nat && !rb.c.nat, 'Translate once, at the edge that faces the ISP.'),
        C('Stretch: an open dynamic protocol (OSPF) on both routers', rh.c.proto === 'OSPF' && rb.c.proto === 'OSPF', 'OSPF is open, scales with areas, and converges fast.', true)];
    },
    debrief: { q: [['Pings from HQ reach the branch but replies never come back. First thought?', 'A missing return route. Routing is per direction; the branch router needs a route back to HQ\'s subnet (or a default pointing at HQ).'],
      ['Static or dynamic routing here?', 'Two sites: static is fine and predictable. Add sites or redundant links and OSPF earns its keep: it finds new paths on its own when a link drops.'],
      ['What does the router do with a packet when nothing matches?', 'It uses the default route (0.0.0.0/0). With no default route, it drops the packet and may send ICMP unreachable.']],
      trap: ['Longest prefix match beats administrative distance; AD only breaks ties between protocols.', 'Static AD 1, OSPF 110: a floating static uses a higher AD (e.g. 200) as a backup.', 'A next-hop must be on a connected subnet.'] } });

  M.push({ id: 'd3-observe', dom: 3, obj: ['3.2', '3.1', '3.5'], title: 'Make it observable', time: '~10 min',
    brief: '<p>The network runs, but nobody can see it. Add a <b>Syslog / SIEM</b> server, a <b>Monitoring</b> server for SNMP and NetFlow, and an <b>NTP</b> server (Server → Role). Name them, then point FW-EDGE, CORE and SW-ACC at them by name. Lock management down to encrypted protocols.</p>',
    goals: ['Syslog to a SIEM at a sensible level', 'SNMPv3 everywhere', 'One time source', 'Flow data from the core', 'Encrypted management only'],
    palette: { server: 3 }, fields: { server: ['role'], firewall: ['syslog', 'slevel', 'snmp', 'ntp', 'netflow', 'mgmt', 'backup'], l3: ['syslog', 'slevel', 'snmp', 'ntp', 'netflow', 'mgmt', 'backup'], sw: ['syslog', 'slevel', 'snmp', 'ntp', 'netflow', 'mgmt', 'backup'] }, epf: {},
    start: { d: [D('isp', 'isp', 'ISP', 0, 1), D('fw', 'firewall', 'FW-EDGE', 3, 1), D('c', 'l3', 'CORE', 6, 3), D('a', 'sw', 'SW-ACC', 9, 5), D('w', 'server', 'APP-1', 9, 1, { role: 'Web' }), D('p', 'pc', 'PC-1', 11, 6)],
      l: [L('l1', 'isp', 'fw', 'Single-mode fiber (LR)'), L('l2', 'fw', 'c', 'Cat6a'), L('l3', 'c', 'a', 'Multimode fiber (SR)'), L('l4', 'c', 'w', 'Cat6a'), L('l5', 'a', 'p', 'Cat6')] },
    check: function (N, h) {
      var devs = ['FW-EDGE', 'CORE', 'SW-ACC'].map(h.dev), srv = h.all('server'), core = h.dev('CORE');
      function role(r) { return srv.filter(function (s) { return s.c.role === r && h.reach(s, core); })[0]; }
      var siem = role('Syslog / SIEM'), mon = role('Monitoring (SNMP + NetFlow)'), ntp = role('NTP');
      function eq(a, b) { return b && String(a || '').trim().toLowerCase() === b.name.toLowerCase(); }
      return [C('A Syslog / SIEM server is connected to the network', siem, 'Add a server, set Role = Syslog / SIEM, and connect it to CORE.'),
        C('FW-EDGE, CORE and SW-ACC all send syslog to it (by name)', siem && devs.every(function (d) { return eq(d.c.syslog, siem); }), 'Each device → "Send syslog to" = the SIEM server\'s name.'),
        C('Logging level is 4–6 on every device (not 7 Debug, not 0–3)', devs.every(function (d) { var n = parseInt(d.c.slevel, 10); return n >= 4 && n <= 6; }), 'Debug floods the SIEM; 0–3 hides warnings you want to see.'),
        C('SNMPv3 on every device', devs.every(function (d) { return d.c.snmp === 'v3'; }), 'v1/v2c send the community string in clear text.'),
        C('A Monitoring server exists and CORE exports NetFlow', mon && core.c.netflow, 'Add a server with Role = Monitoring; turn on NetFlow on CORE.'),
        C('Every device syncs to the same NTP server', ntp && devs.every(function (d) { return eq(d.c.ntp, ntp); }), 'Logs from different boxes only line up when the clocks agree.'),
        C('Management is SSH and/or HTTPS only', devs.every(function (d) { return /^(SSH|HTTPS|SSH \+ HTTPS)$/.test(d.c.mgmt || ''); }), 'Telnet and HTTP send passwords in clear text.'),
        C('Stretch: nightly config backups on all three', devs.every(function (d) { return d.c.backup; }), 'A config backup turns a dead switch into a 20-minute swap.', true),
        C('Stretch: the edge firewall exports flows too', h.dev('FW-EDGE').c.netflow, 'Edge flows show who talks to the internet and how much.', true)];
    },
    debrief: { q: [['SNMP polling vs traps?', 'Polling: the manager asks agents on UDP 161 on a schedule. Traps: the agent pushes an alert to the manager on UDP 162 when something happens. You want both.'],
      ['Why does NTP matter for security work?', 'Correlating an incident across firewall, switch and server logs only works if the timestamps agree. Kerberos and certificates also fail on clock skew.'],
      ['What does NetFlow give you that syslog doesn\'t?', 'Who talked to whom, on which ports, how much, and when. Top talkers and exfiltration show up here. It carries no payload.']],
      trap: ['Syslog severity: lower number = worse. 0 Emergency … 7 Debug.', 'Only SNMPv3 adds authentication and encryption.', 'A baseline is what lets you call something abnormal.'] } });

  M.push({ id: 'd3-ha', dom: 3, obj: ['3.3', '2.1', '2.2'], title: 'No single point of failure', time: '~15 min',
    brief: '<p>The CFO wants the head office to survive any one box or line failing. You have two ISPs, an access switch and a PC. Add <b>two firewalls</b> and <b>two core (L3) switches</b> and wire it so that losing any single one changes nothing for PC-1.</p>',
    goals: ['Two ISPs, two firewalls in an HA pair', 'Every core to every firewall', 'FHRP virtual gateway on the cores', 'Access switch dual-homed', 'Loops handled', 'Hosts use the virtual IP'],
    palette: { firewall: 2, l3: 2 }, fields: { firewall: ['ha'], l3: ['stp', 'fhrp', 'vip'], pc: ['gw'] }, epf: {}, lacp: true,
    start: { d: [D('ia', 'isp', 'ISP-A', 2, 0), D('ib', 'isp', 'ISP-B', 9, 0), D('acc', 'sw', 'ACC-1', 6, 6, { stp: 'RSTP (802.1w)' }), D('pc', 'pc', 'PC-1', 10, 6)], l: [L('lp', 'acc', 'pc', 'Cat6')] },
    check: function (N, h) {
      var fws = h.all('firewall'), cores = h.all('l3'), ia = h.dev('ISP-A'), ib = h.dev('ISP-B'), acc = h.dev('ACC-1'), pc = h.dev('PC-1');
      var vip = cores.length === 2 && ip2n(cores[0].c.vip);
      return [C('Both ISPs land on firewalls (two firewalls in total)', fws.length === 2 && fws.some(function (f) { return h.between(f, ia).length; }) && fws.some(function (f) { return h.between(f, ib).length; }), 'Connect ISP-A and ISP-B to the firewalls.'),
        C('The firewalls are an HA pair (both set to the same HA mode) with a link between them', fws.length === 2 && fws[0].c.ha && fws[0].c.ha === fws[1].c.ha && h.between(fws[0], fws[1]).length, 'Set High availability on both and add a sync/heartbeat link.'),
        C('Each core switch connects to both firewalls', cores.length === 2 && fws.length === 2 && cores.every(function (c) { return fws.every(function (f) { return h.between(c, f).length; }); }), 'Full mesh between the two layers: 4 links.'),
        C('Cores run the same FHRP (VRRP or HSRP) with the same virtual IP', cores.length === 2 && cores[0].c.fhrp && cores[0].c.fhrp === cores[1].c.fhrp && vip !== null && vip === ip2n(cores[1].c.vip), 'e.g. VRRP, virtual IP 10.1.0.1 on both.'),
        C('ACC-1 has an uplink to each core', cores.length === 2 && cores.every(function (c) { return h.between(acc, c).length; }), 'Dual-home the access switch.'),
        C('PC-1 uses the virtual IP as its default gateway', vip !== null && vip !== false && ip2n(pc.c.gw) === vip, 'Hosts point at the VIP, never at one core\'s real address.'),
        C('Spanning tree is on both cores (redundant switch links make loops)', cores.length === 2 && cores.every(function (c) { return c.c.stp; }), 'Turn on STP/RSTP on both cores.'),
        C('Stretch: the cores are joined by two or more links, all bundled with LACP', cores.length === 2 && (function (ls) { return ls.length >= 2 && ls.every(function (l) { return l.lacp; }); })(h.between(cores[0], cores[1])), 'Two links between the cores, both marked LACP: one logical link, both forwarding.', true),
        C('Stretch: RSTP (802.1w) rather than legacy STP on the cores', cores.length === 2 && cores.every(function (c) { return /RSTP/.test(c.c.stp || ''); }), 'RSTP converges in about a second instead of 30–50.', true)];
    },
    debrief: { q: [['What does an FHRP actually solve?', 'Hosts have one default gateway. VRRP or HSRP lets two routers share a virtual IP and MAC; if the active one dies, the standby takes over and hosts never notice.'],
      ['Why bundle the core links with LACP instead of two separate links?', 'With separate links, spanning tree blocks one. LACP (802.3ad) makes them one logical link, so both carry traffic and either can fail.'],
      ['What single points of failure can\'t you fix with more boxes?', 'Power, the building and people. That is UPS and generator, a second site, and documented runbooks. Then RTO and RPO decide how much to spend.']],
      trap: ['VRRP is the open standard; HSRP is Cisco.', 'Active-passive: one firewall forwards and the other waits with synced state.', 'Redundant Layer 2 links without STP = broadcast storm.'] } });

  M.push({ id: 'd4-dmz', dom: 4, obj: ['4.3', '4.1', '1.4'], title: 'Screened subnet (DMZ)', time: '~12 min',
    brief: '<p>The public web and mail servers live in a DMZ; the database and staff live inside. First select each firewall link and set its zone (outside, dmz, inside). Then write FW\'s rules: zone to zone plus port, top to bottom, first match wins, and anything unmatched is denied.</p><p class="small muted">Real rules also name hosts; zones keep this one quick.</p>',
    goals: ['Zones on every firewall interface', 'Internet → DMZ web (443) and mail (25) only', 'DMZ → database (1433) only', 'Inside users browse out', 'Nothing from the internet to the inside'],
    palette: {}, noAdd: true, fields: { firewall: ['rules'] }, epf: { firewall: ['zone'], sw: [] },
    start: { d: [D('isp', 'isp', 'ISP', 0, 3), D('fw', 'firewall', 'FW', 3, 3), D('sd', 'sw', 'SW-DMZ', 6, 1), D('web', 'server', 'WEB', 9, 0, { role: 'Web' }), D('mail', 'server', 'MAIL', 9, 2, { role: 'Mail' }), D('si', 'sw', 'SW-IN', 6, 5), D('db', 'server', 'DB', 9, 4, { role: 'Database' }), D('pc', 'pc', 'PC-ADMIN', 9, 6)],
      l: [L('o', 'isp', 'fw', 'Single-mode fiber (LR)'), L('d', 'fw', 'sd', 'Cat6a'), L('w', 'sd', 'web', 'Cat6a'), L('m', 'sd', 'mail', 'Cat6a'), L('i', 'fw', 'si', 'Cat6a'), L('b', 'si', 'db', 'Cat6a'), L('p', 'si', 'pc', 'Cat6')] },
    check: function (N, h) {
      var fw = h.dev('FW'), z = function (n) { return h.zoneOf(h.dev(n), fw); };
      var zok = z('ISP') === 'outside' && z('WEB') === 'dmz' && z('MAIL') === 'dmz' && z('DB') === 'inside' && z('PC-ADMIN') === 'inside';
      function A(s, d, p) { return h.fw(fw, s, d, p); }
      var rules = fw.c.rules || [];
      return [C('Zones: ISP side outside, SW-DMZ side dmz, SW-IN side inside', zok, 'Select each link touching FW and set FW\'s zone.'),
        C('Internet can reach the web server on 443', A('outside', 'dmz', 443), 'Rule: outside → dmz, port 443, allow.'),
        C('Internet can deliver mail on 25', A('outside', 'dmz', 25), 'Rule: outside → dmz, port 25, allow.'),
        C('Internet can NOT reach the inside (1433, 445, 3389, 22 all blocked)', [1433, 445, 3389, 22].every(function (p) { return !A('outside', 'inside', p); }), 'No rule should allow outside → inside.'),
        C('Internet can NOT SSH or RDP into the DMZ (22, 3389)', !A('outside', 'dmz', 22) && !A('outside', 'dmz', 3389), 'Only 443 and 25 from outside.'),
        C('The DMZ can query the database on 1433', A('dmz', 'inside', 1433), 'Rule: dmz → inside, port 1433, allow.'),
        C('The DMZ can NOT reach anything else inside (445, 3389, 22)', [445, 3389, 22].every(function (p) { return !A('dmz', 'inside', p); }), 'If the web server is owned, this is what stops the attacker moving inward.'),
        C('Inside users can browse out (443) and resolve names (53)', A('inside', 'outside', 443) && A('inside', 'outside', 53), 'Rules: inside → outside 443 and 53 (add 80 if you like).'),
        C('Stretch: admins can SSH inside → DMZ, and nothing allows Telnet (23) anywhere', A('inside', 'dmz', 22) && ZONES.slice(1).every(function (s) { return ZONES.slice(1).every(function (d) { return !A(s, d, 23); }); }), 'inside → dmz 22 allow; never 23.', true),
        C('Stretch: no "any → any" allow rule (least privilege)', rules.every(function (r) { return !(r.a === 'allow' && (r.s || 'any') === 'any' && (r.d || 'any') === 'any'); }), 'Every allow names its zones.', true)];
    },
    debrief: { q: [['Why a DMZ at all?', 'Public servers get attacked. Putting them in their own zone means a compromised web server still has to get through the firewall to reach the database and staff.'],
      ['Do you need a rule for the replies?', 'Not on a stateful firewall. It tracks each session and lets the return traffic back automatically. A stateless ACL needs both directions.'],
      ['What is implicit deny?', 'The invisible last rule: anything you did not allow is dropped. That is why rule order and specificity matter.']],
      trap: ['ACLs are processed top-down; the first match wins.', 'Standard ACLs go near the destination; extended ACLs go near the source.', 'N10-009 says "screened subnet" for DMZ.'] } });

  M.push({ id: 'd4-access', dom: 4, obj: ['4.3', '4.1', '4.2'], title: 'Lock down the access layer', time: '~10 min',
    brief: '<p>An auditor walked in, plugged a laptop into the lobby jack and got an address. Fix the access switch: staff PCs prove who they are, devices that can\'t (printer, camera) are pinned by MAC, the camera is fenced into its own VLAN, and unused jacks are dead.</p>',
    goals: ['802.1X for PCs via RADIUS', 'Port security for printer and camera', 'Camera in an IoT VLAN', 'Unused ports shut and parked', 'Stop rogue DHCP and ARP spoofing', 'Encrypted management'],
    palette: {}, noAdd: true, fields: { sw: ['vlans', 'radius', 'snoop', 'dai', 'bpdu', 'shutUnused', 'bh', 'mgmt'] }, epf: { sw: ['vlan', 'portsec', 'dot1x'] },
    start: { d: [D('sw', 'sw', 'SW-ACC', 5, 3, { vlans: '10' }), D('rad', 'server', 'RADIUS', 10, 1, { role: 'RADIUS' }), D('p1', 'pc', 'PC-1', 1, 0), D('p2', 'pc', 'PC-2', 4, 0), D('pr', 'printer', 'PRN-1', 1, 6), D('cam', 'camera', 'CAM-1', 9, 6)],
      l: [L('l1', 'sw', 'p1', 'Cat6', '', { sw: { vlan: '10' } }), L('l2', 'sw', 'p2', 'Cat6', '', { sw: { vlan: '10' } }), L('l3', 'sw', 'pr', 'Cat6', '', { sw: { vlan: '10' } }), L('l4', 'sw', 'cam', 'Cat6', '', { sw: { vlan: '10' } }), L('l5', 'sw', 'rad', 'Cat6', '', { sw: { vlan: '10' } })] },
    check: function (N, h) {
      var sw = h.dev('SW-ACC'), port = function (n) { return h.port(h.dev(n)); }, p1 = port('PC-1'), p2 = port('PC-2'), pr = port('PRN-1'), cam = port('CAM-1');
      var v = vlist(sw.c.vlans), bh = +String(sw.c.bh || '').trim();
      var used = N.l.map(function (l) { return h.ep(l, sw).vlan; }).filter(Boolean).map(Number);
      return [C('802.1X on both PC ports, and SW-ACC points at the RADIUS server', p1.e.dot1x && p2.e.dot1x && String(sw.c.radius || '').trim().toLowerCase() === 'radius', 'PC links: 802.1X on. SW-ACC: RADIUS server = RADIUS.'),
        C('Printer and camera ports use port security (they can\'t run 802.1X)', pr.e.portsec && cam.e.portsec, 'Sticky MAC on those two ports.'),
        C('The camera is in its own IoT VLAN, created on the switch', cam.vlan !== p1.vlan && cam.vlan !== p2.vlan && cam.vlan !== 1 && v.indexOf(cam.vlan) >= 0, 'e.g. VLAN 40 on the camera port, and add 40 to VLANs created.'),
        C('Unused ports are shut down and parked in a black-hole VLAN nobody uses', sw.c.shutUnused && bh > 1 && used.indexOf(bh) < 0, 'Shut down unused ports on; black-hole VLAN e.g. 666.'),
        C('DHCP snooping is on (stops rogue DHCP servers)', sw.c.snoop, 'Only trusted ports may answer DHCP.'),
        C('Dynamic ARP inspection is on (stops ARP spoofing)', sw.c.dai && sw.c.snoop, 'DAI checks ARP against the DHCP snooping table, so it needs snooping too.'),
        C('Management is SSH and/or HTTPS only', /^(SSH|HTTPS|SSH \+ HTTPS)$/.test(sw.c.mgmt || ''), 'Not Telnet, not HTTP.'),
        C('Stretch: BPDU guard on access ports', sw.c.bpdu, 'Someone plugs in a home switch: the port shuts instead of joining spanning tree.', true),
        C('Stretch: the black-hole VLAN is also created on the switch', bh > 1 && v.indexOf(bh) >= 0, 'Add it to VLANs created.', true)];
    },
    debrief: { q: [['Name the three roles in 802.1X.', 'Supplicant (the laptop), authenticator (the switch port), authentication server (RADIUS). EAP carries the conversation; the port only opens after RADIUS says yes.'],
      ['How do DHCP snooping and DAI work together?', 'Snooping marks uplinks trusted, drops DHCP offers from untrusted ports, and builds a table of who got which IP on which port. DAI drops ARP replies that don\'t match that table.'],
      ['What does port security stop?', 'MAC flooding (CAM table overflow) and someone swapping a printer for a laptop. A sticky MAC learns the first device and shuts or restricts the port on a violation.']],
      trap: ['802.1X = port authentication; 802.1Q = VLAN tagging.', 'Printers and cameras usually can\'t do 802.1X: use port security or MAB.', 'An on-path (MITM) attack on a LAN usually starts with ARP spoofing.'] } });

  M.push({ id: 'd5-fix', dom: 5, obj: ['5.2', '5.3', '5.1'], title: 'Ticket queue: fix the broken office', time: '~15 min',
    brief: '<p>Monday morning, seven tickets. Work them with the method: identify, theory, test, fix, verify. Everything is on the board; select links and devices to inspect them.</p><ol class="small">' +
      '<li><b>SALES-2</b> can\'t reach anything since moving to Building B.</li><li>Nobody in <b>Engineering in Building B</b> can reach the router.</li><li>Switch logs: <code>%CDP-4-NATIVE_VLAN_MISMATCH</code> on the SW1–SW2 trunk.</li>' +
      '<li>The <b>file server</b> is painfully slow; its interface shows late collisions.</li><li>The <b>Building B link</b> died after Facilities re-pulled the 1.5 km run.</li><li>New Sales laptops get <code>169.254.x.x</code>.</li><li><b>PRN-1</b> and <b>SALES-1</b> keep dropping off with "duplicate address" pop-ups.</li></ol>',
    goals: ['Close all seven tickets'], palette: {}, noAdd: true,
    fields: { router: ['dhcp', 'pool'], pc: ['ip', 'gw'], printer: ['ip', 'gw'] }, epf: { sw: ['mode', 'vlan', 'allowed', 'native', 'duplex'], router: ['subifs'], server: ['duplex'], pc: ['duplex'] },
    start: { d: [D('r1', 'router', 'R1', 2, 0, { dhcp: true, pool: '10.0.11.100-10.0.11.200' }), D('s1', 'sw', 'SW1', 2, 3, { vlans: '10,20' }), D('s2', 'sw', 'SW2', 9, 3, { vlans: '10,20' }), D('fs', 'server', 'SRV-FS', 0, 5, { role: 'File', ip: '10.0.10.10/24', gw: '10.0.10.1' }),
      D('a1', 'pc', 'SALES-1', 2, 6, { ip: '10.0.10.20/24', gw: '10.0.10.1' }), D('prn', 'printer', 'PRN-1', 4, 6, { ip: '10.0.10.20/24', gw: '10.0.10.1' }), D('a2', 'pc', 'SALES-2', 8, 6), D('e2', 'pc', 'ENG-2', 11, 6)],
      l: [L('lr', 'r1', 's1', 'Cat6', '', { s1: { mode: 'trunk' }, r1: { subifs: '10:10.0.10.1/24\n20:10.0.20.1/24' } }),
        L('lt', 's1', 's2', 'Multimode fiber (SR)', 'Bldg A → Bldg B · 1.5 km', { s1: { mode: 'trunk', allowed: '10,20', native: '999' }, s2: { mode: 'trunk', allowed: '10', native: '1' } }),
        L('lf', 's1', 'fs', 'Cat6', '', { s1: { vlan: '10', duplex: 'full' }, fs: { duplex: 'half' } }), L('la1', 's1', 'a1', 'Cat6', '', { s1: { vlan: '10' } }), L('lp', 's1', 'prn', 'Cat6', '', { s1: { vlan: '10' } }),
        L('la2', 's2', 'a2', 'Cat6', '', { s2: { vlan: '20' } }), L('le2', 's2', 'e2', 'Cat6', '', { s2: { vlan: '20' } })] },
    check: function (N, h) {
      var s1 = h.dev('SW1'), s2 = h.dev('SW2'), r1 = h.dev('R1'), t = h.trunk(h.between(s1, s2)[0]), lf = h.between(s1, h.dev('SRV-FS'))[0];
      function carries(e, v) { var a = h.allowed(e); return !a || a.indexOf(v) >= 0; }
      var dsw = h.ep(lf, s1).duplex || 'auto', dsv = h.ep(lf, h.dev('SRV-FS')).duplex || 'auto';
      var pr = poolRange(r1.c.pool), n10 = cidr('10.0.10.0/24');
      var a = cidr(h.dev('SALES-1').c.ip), b = cidr(h.dev('PRN-1').c.ip);
      return [C('1 · SALES-2 is back in VLAN 10', h.port(h.dev('SALES-2')).vlan === 10 && h.port(h.dev('SALES-2')).mode === 'access', 'Inspect the SALES-2 link: its access VLAN is wrong.'),
        C('2 · The trunk carries VLAN 20 on both ends', t.ea.mode === 'trunk' && t.eb.mode === 'trunk' && carries(t.ea, 20) && carries(t.eb, 20) && carries(t.ea, 10) && carries(t.eb, 10), 'Compare the allowed VLAN lists on each end of SW1–SW2.'),
        C('3 · Native VLAN matches on both trunk ends', h.native(t.ea) === h.native(t.eb), 'One end says 999, the other says 1.'),
        C('4 · Duplex matches between SW1 and the file server', dsw === dsv && dsw !== 'half', 'Late collisions = duplex mismatch. Set both ends to auto (or both full).'),
        C('5 · The 1.5 km Building B run uses single-mode fiber', /Single-mode/.test(h.between(s1, s2)[0].m), 'Multimode does not reach 1.5 km.'),
        C('6 · The DHCP pool hands out VLAN 10 addresses (10.0.10.x), not the gateway', r1.c.dhcp && pr && inNet(pr.a, n10) && inNet(pr.b, n10) && pr.a > n10.net && pr.b < n10.bc && (ip2n('10.0.10.1') < pr.a || ip2n('10.0.10.1') > pr.b), 'The pool sits in 10.0.11.x, a subnet nobody is on.'),
        C('7 · SALES-1 and PRN-1 no longer share an IP, and both stay valid in VLAN 10', (!a || (inNet(a.ip, n10) && hostOK(a))) && b && inNet(b.ip, n10) && hostOK(b) && (!a || a.ip !== b.ip) && (!pr || !a || a.ip < pr.a || a.ip > pr.b) && (!pr || b.ip < pr.a || b.ip > pr.b), 'Give one a new static address outside the pool, or clear SALES-1 so it uses DHCP.'),
        C('Stretch: native VLAN is unused (not 1, 10 or 20)', [1, 10, 20].indexOf(h.native(t.ea)) < 0 && h.native(t.ea) === h.native(t.eb), 'Use 999 on both ends.', true),
        C('Stretch: speed and duplex left on auto on both ends', dsw === 'auto' && dsv === 'auto', 'Hard-coding one side is how mismatches start.', true)];
    },
    debrief: { q: [['Walk me through how you\'d work ticket 1 out loud.', 'Identify: one user, since a move. Theory: the new port\'s config (VLAN) or patching. Test: check the port\'s VLAN against the user\'s subnet. Fix: set access VLAN 10. Verify: the user gets a 10.0.10.x lease and can browse. Document the change.'],
      ['Late collisions on a full-duplex network: what are they telling you?', 'Duplex mismatch. One side is half duplex and still listens for collisions; the full side just talks. Symptoms: slow, CRC errors, late collisions on the half side.'],
      ['A laptop has 169.254.x.x but others on the same switch are fine. Where do you look?', 'That port: VLAN, link and the cable first. If a whole VLAN fails, look at the DHCP scope, pool exhaustion, or the relay.']],
      trap: ['Step 1 is "identify the problem", not "establish a theory".', 'Document findings is the last step, after verifying.', 'A native VLAN mismatch does not drop the trunk; it leaks traffic between two VLANs.'] } });

  M.push({ id: 'd5-perf', dom: 5, obj: ['5.4', '5.5', '3.2'], title: 'Ticket queue: slow and choppy', time: '~10 min',
    brief: '<p>Three performance tickets on a working network:</p><ol class="small"><li>Calls on <b>PHONE-1</b> sound choppy every afternoon when the backup job runs.</li><li>The <b>Wi-Fi in the warehouse</b> drops: AP-W1 and AP-W2 are next to each other and both on channel 6.</li><li>Nobody can say which host is eating the internet link at 2 p.m.</li></ol>' +
      '<p>Fix what you can on the board: put voice in its own VLAN with QoS (switch: Voice VLAN + QoS settings below), fix the channels, and add the visibility you need.</p>',
    goals: ['Voice VLAN and QoS for the phone', 'No co-channel APs', 'Flow data to find top talkers'],
    palette: { server: 1 }, fields: { sw: ['vlans', 'qos'], ap: ['band', 'ch'], router: ['netflow'], server: ['role'] }, epf: { sw: ['vlan', 'voice'] },
    start: { d: [D('r1', 'router', 'R1', 2, 1), D('s1', 'sw', 'SW1', 5, 3, { vlans: '10' }), D('ph', 'phone', 'PHONE-1', 1, 6), D('bk', 'server', 'BACKUP', 5, 6, { role: 'Backup' }), D('w1', 'ap', 'AP-W1', 8, 1, { band: '2.4 GHz', ch: '6' }), D('w2', 'ap', 'AP-W2', 11, 1, { band: '2.4 GHz', ch: '6' })],
      l: [L('l1', 'r1', 's1', 'Cat6'), L('l2', 's1', 'ph', 'Cat6', '', { s1: { vlan: '10' } }), L('l3', 's1', 'bk', 'Cat6a', '', { s1: { vlan: '10' } }), L('l4', 's1', 'w1', 'Cat6'), L('l5', 's1', 'w2', 'Cat6')] },
    check: function (N, h) {
      var s1 = h.dev('SW1'), ph = h.port(h.dev('PHONE-1')), w1 = h.dev('AP-W1'), w2 = h.dev('AP-W2'), r1 = h.dev('R1');
      var vv = +String(ph.e.voice || '').trim(), mon = h.all('server').filter(function (s) { return s.c.role === 'Monitoring (SNMP + NetFlow)' && h.reach(s, r1); })[0];
      var c1 = +String(w1.c.ch || '').trim(), c2 = +String(w2.c.ch || '').trim();
      return [C('The phone port has a voice VLAN, separate from the data VLAN, and it exists on SW1', vv > 1 && vv !== ph.vlan && vlist(s1.c.vlans).indexOf(vv) >= 0, 'Phone link → Voice VLAN e.g. 30; add 30 to VLANs created.'),
        C('QoS on SW1 trusts and prioritises voice (DSCP EF)', /EF|priority/i.test(s1.c.qos || ''), 'SW1 → QoS: "Prioritise voice (DSCP EF)".'),
        C('AP-W1 and AP-W2 no longer share a channel (2.4 GHz: 1, 6, 11)', c1 !== c2 && (w1.c.band !== '2.4 GHz' || [1, 6, 11].indexOf(c1) >= 0) && (w2.c.band !== '2.4 GHz' || [1, 6, 11].indexOf(c2) >= 0), 'e.g. AP-W1 on 1, AP-W2 on 11.'),
        C('A monitoring server collects NetFlow from R1 (top talkers)', mon && r1.c.netflow, 'Add a server, Role = Monitoring, connect it, and turn on NetFlow on R1.'),
        C('Stretch: the backup server is out of the user VLAN', h.port(h.dev('BACKUP')).vlan !== ph.vlan && h.port(h.dev('BACKUP')).vlan !== 1, 'Move it to its own VLAN (e.g. 50) and add that VLAN to SW1.', true)];
    },
    debrief: { q: [['What makes voice "choppy", technically?', 'Jitter (uneven delay) and packet loss, usually from congestion. Voice wants under ~150 ms latency, under ~30 ms jitter and under 1% loss.'],
      ['How does QoS fix it?', 'The phone marks voice DSCP EF (46). The switch trusts that marking and puts voice in a priority queue, so the backup traffic waits instead of the call.'],
      ['How do you find the top talker?', 'Flow data (NetFlow/IPFIX/sFlow) from the router or firewall, sorted by bytes for that time window. SNMP interface graphs tell you the link is full; flows tell you who filled it.']],
      trap: ['Jitter = variation in delay; latency = the delay itself.', 'Co-channel interference = same channel; adjacent-channel = overlapping channels.', 'More AP power is not always better.'] } });

  M.push({ id: 'sandbox', dom: 0, obj: [], title: 'Sandbox', time: 'free build', sandbox: true,
    brief: '<p>Every part, every setting, no checks. Sketch an interview answer, plan a home lab, or rebuild a Messer diagram from memory.</p>',
    goals: [], palette: { isp: 3, router: 6, firewall: 4, sw: 8, l3: 4, ap: 6, server: 8, pc: 12, laptop: 6, printer: 4, phone: 6, camera: 6, ids: 2, lb: 2 }, fields: {}, epf: null, lacp: true,
    start: { d: [], l: [] }, check: null, debrief: null });


  NB.missions = M;

  // ---------- UI ----------
  var COLS = 12, ROWS = 7, CW = 80, CH = 76;
  var css = document.createElement('style');
  css.textContent =
    '.nb .brd{background:#070b10;border:1px solid var(--line);border-radius:12px;overflow-x:auto;overflow-y:hidden;touch-action:manipulation;-webkit-overflow-scrolling:touch}.nb svg{display:block;width:100%;min-width:720px;height:auto;user-select:none;-webkit-user-select:none}@media (min-width:1000px){.nb svg{min-width:0}}' +
    '.nb .dv{cursor:pointer}.nb .dv rect{stroke-width:2}.nb .dv.sel rect{stroke:#fff;stroke-width:3}.nb .dv text{pointer-events:none}' +
    '.nb .ln{cursor:pointer}.nb .lnsel{stroke:#fff!important}.nb .lbl{font:600 11.5px var(--mono);paint-order:stroke;stroke:#070b10;stroke-width:3px;pointer-events:none}' +
    '.nb .tool{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0}.nb .pal{display:flex;flex-wrap:wrap;gap:6px}.nb .pal button small{opacity:.7}' +
    '.nb .side{display:flex;flex-direction:column;gap:10px}.nb .fm label{display:block;font-size:.82rem;color:var(--muted);margin:8px 0 3px}.nb .fm input[type=text],.nb .fm select,.nb .fm textarea{width:100%;background:#070b10;border:1px solid var(--line2);border-radius:8px;padding:8px 10px;color:var(--text);font:13px var(--mono)}' +
    '.nb .fm textarea{min-height:70px}.nb .fm .ck{display:flex;gap:8px;align-items:center;color:var(--text);font-size:.9rem;margin:8px 0}.nb .fm h4{margin:12px 0 2px;font-size:.85rem;color:var(--acc)}' +
    '.nb .rl{display:grid;grid-template-columns:1fr 1fr 1fr 1fr auto auto;gap:4px;margin:4px 0}.nb .rl select,.nb .rl input{padding:6px!important;font-size:12px!important}' +
    '.nb .res li{margin:4px 0;list-style:none}.nb .res ul{padding:0}.nb .res .h{color:var(--muted);font-size:.85rem;margin-left:22px}.nb .stars{color:var(--lock);font-size:1.2rem;letter-spacing:2px}' +
    '.nb .mis{display:grid;gap:8px}.nb details summary{cursor:pointer;font-weight:600}.nb details{margin:6px 0}.nb .goal li{margin:2px 0}' +
    '@media (max-width:600px){.nb .rl{grid-template-columns:1fr 1fr 1fr}}@media (min-width:1000px){.nb .grid{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:12px;align-items:start}}';
  document.head.appendChild(css);

  function starStr(n) { return '★★★'.slice(0, n) + '☆☆☆'.slice(0, 3 - n); }

  NB.render = function (m, args, api) {
    var st = load(); st.m = st.m || {};
    if (!args[0]) return list(m, st);
    var ms = M.filter(function (x) { return x.id === args[0]; })[0];
    if (!ms) return list(m, st);
    play(m, ms, st, api);
  };
  NB.stars = function () { var st = load(), n = 0; Object.keys(st.m || {}).forEach(function (k) { n += st.m[k].best || 0; }); return n; };

  function list(m, st) {
    var DN = { 1: 'Domain 1 · Networking concepts', 2: 'Domain 2 · Implementation', 3: 'Domain 3 · Operations', 4: 'Domain 4 · Security', 5: 'Domain 5 · Troubleshooting' };
    var tot = 0, got = 0; M.forEach(function (x) { if (!x.sandbox) { tot += 3; got += ((st.m[x.id] || {}).best || 0); } });
    var h = '<div class="nb"><h1>Build</h1><p class="muted">Build and configure real-looking networks, one scenario at a time. Every mission is checked automatically and ends with the interview questions it prepares you for. Stars: 1 for passing, up to 3 for the stretch goals.</p>' +
      '<div class="panel" style="margin-bottom:12px"><div class="row" style="align-items:center"><span class="grow"><b>' + got + ' / ' + tot + ' stars</b><div class="small muted">How it works: add parts from the palette, press Connect and tap two devices to cable them, then tap any device or cable to configure it. Press Check when you think it\'s right.</div></span></div></div>';
    [1, 2, 3, 4, 5].forEach(function (d) {
      var ms = M.filter(function (x) { return x.dom === d; }); if (!ms.length) return;
      h += '<div class="tier"><h2>' + DN[d] + '</h2></div><div class="mis">' + ms.map(card).join('') + '</div>';
    });
    h += '<div class="tier"><h2>Free build</h2></div><div class="mis">' + card(M.filter(function (x) { return x.sandbox; })[0]) + '</div></div>';
    m.innerHTML = h;
    function card(x) {
      var b = (st.m[x.id] || {}).best || 0;
      return '<button class="li" data-go="#build/' + x.id + '"><span class="chip ' + (b ? 'ok' : '') + '">' + (x.sandbox ? '∞' : starStr(b)) + '</span><span class="grow"><b>' + esc(x.title) + '</b><div class="s">' + (x.obj.length ? 'Objectives ' + x.obj.join(', ') + ' · ' : '') + esc(x.time) + '</div></span><span class="muted">›</span></button>';
    }
  }

  function play(m, ms, st, api) {
    var rec = st.m[ms.id] = st.m[ms.id] || {};
    var N = rec.net ? rec.net : clone(ms.start);
    var sel = null, linking = null, lastRes = null;
    function persist() { rec.net = N; save(st); }
    function byId(id) { return N.d.filter(function (d) { return d.id === id; })[0]; }
    function lnk(id) { return N.l.filter(function (l) { return l.id === id; })[0]; }
    function used(t) { return N.d.filter(function (d) { return d.t === t && !d.fixed; }).length; }
    function uid(p) { var i = 1; while (byId(p + i) || lnk(p + i)) i++; return p + i; }
    function free() { for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) if (!N.d.some(function (d) { return d.x === x && d.y === y; })) return { x: x, y: y }; return null; }
    function cx(d) { return d.x * CW + CW / 2; } function cy(d) { return d.y * CH + CH / 2; }

    m.innerHTML = '<div class="nb"><div class="row" style="margin-bottom:6px;gap:8px;align-items:center"><button class="btn sm ghost" data-go="#build">← Missions</button><span class="grow"></span><span class="stars" title="Best">' + (ms.sandbox ? '' : starStr(rec.best || 0)) + '</span></div>' +
      '<div class="tag">' + (ms.dom ? 'Domain ' + ms.dom + ' · Objectives ' + ms.obj.join(', ') + ' · ' + esc(ms.time) : 'Free build') + '</div><h1 style="margin:4px 0 6px">' + esc(ms.title) + '</h1>' +
      '<details class="panel" open><summary>Scenario</summary>' + ms.brief + (ms.goals.length ? '<ul class="goal small">' + ms.goals.map(function (g) { return '<li>' + esc(g) + '</li>'; }).join('') + '</ul>' : '') + '</details>' +
      '<div class="tool"><div class="pal" id="pal"></div><span class="grow"></span><button class="btn sm" id="cn">🔗 Connect</button>' + (ms.check ? '<button class="btn sm pri" id="ck">✓ Check</button>' : '') + '<button class="btn sm ghost" id="rs">Reset</button></div>' +
      '<div class="small muted" id="hint" style="min-height:1.3em;margin:-4px 0 6px"></div>' +
      '<div class="grid"><div class="brd" id="brd"></div><div class="side"><div class="panel fm" id="pn"></div><div class="panel res" id="res"' + (ms.check ? '' : ' hidden') + '><span class="muted small">Press Check to grade your build.</span></div></div></div></div>';
    var brd = m.querySelector('#brd'), pn = m.querySelector('#pn'), hint = m.querySelector('#hint');

    function pal() {
      var p = ms.palette || {}, h = '';
      Object.keys(p).forEach(function (t) { var left = p[t] - used(t); h += '<button class="btn sm" data-add="' + t + '"' + (left > 0 ? '' : ' disabled') + '>＋ ' + esc(TYPES[t].n) + ' <small>' + left + '</small></button>'; });
      m.querySelector('#pal').innerHTML = h || '<span class="small muted">' + (ms.noAdd ? 'All the parts are already on the board.' : '') + '</span>';
    }
    function board() {
      var W = COLS * CW, Hh = ROWS * CH, s = '<svg viewBox="0 0 ' + W + ' ' + Hh + '" id="sv">';
      for (var y = 0; y < ROWS; y++) for (var x = 0; x < COLS; x++) s += '<circle cx="' + (x * CW + CW / 2) + '" cy="' + (y * CH + CH / 2) + '" r="1.6" fill="#223040" data-cell="' + x + ',' + y + '"/>';
      s += '<rect x="0" y="0" width="' + W + '" height="' + Hh + '" fill="transparent" data-bg="1"/>';
      var pairs = {};
      N.l.forEach(function (l) {
        var a = byId(l.a), b = byId(l.b); if (!a || !b) return;
        var k = [l.a, l.b].sort().join('|'), n = pairs[k] = (pairs[k] || 0) + 1, off = (n - 1) * 7;
        var x1 = cx(a) + off, y1 = cy(a) + off, x2 = cx(b) + off, y2 = cy(b) + off, mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
        var fib = /fiber/.test(l.m), con = /Console/.test(l.m), col = fib ? '#f5a142' : con ? '#8a9bb0' : '#4a7bd0';
        var ea = l.e[l.a] || {}, eb = l.e[l.b] || {}, trunk = ea.mode === 'trunk' || eb.mode === 'trunk';
        s += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="' + (l.m ? col : '#5d6f84') + '" stroke-width="' + (trunk ? 4 : 2.5) + '"' + (l.m ? '' : ' stroke-dasharray="6 5"') + (sel && sel.l === l.id ? ' class="lnsel"' : '') + '/>' +
          '<line class="ln" data-l="' + l.id + '" x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="transparent" stroke-width="18"/>';
        var lab = (MS[l.m] || (l.m ? l.m : '?')) + (trunk ? ' · trunk' : '') + (l.lacp ? ' · LACP' : '');
        s += '<text class="lbl" x="' + mx + '" y="' + (my - 4) + '" text-anchor="middle" fill="' + (l.m ? col : '#8a9bb0') + '">' + esc(lab) + '</text>';
        if (l.note) s += '<text class="lbl" x="' + mx + '" y="' + (my + 10) + '" text-anchor="middle" fill="#f5b942">' + esc(l.note) + '</text>';
      });
      N.d.forEach(function (d) {
        var T = TYPES[d.t], c = KC[T.k], on = sel && sel.d === d.id, lk = linking && linking === d.id;
        s += '<g class="dv' + (on || lk ? ' sel' : '') + '" data-d="' + d.id + '" transform="translate(' + (cx(d) - 30) + ',' + (cy(d) - 22) + ')">' +
          '<rect x="-3" y="-2" width="66" height="40" rx="9" fill="#131a23" stroke="' + c + '"' + (lk ? ' stroke-dasharray="4 3"' : '') + '/>' +
          '<text x="30" y="24" text-anchor="middle" fill="' + c + '" style="font:700 14px var(--mono)">' + T.ab + '</text>' +
          '<text x="30" y="53" text-anchor="middle" fill="#dbe4ee" class="lbl" style="font-size:12.5px">' + esc(d.name) + '</text></g>';
      });
      brd.innerHTML = s + '</svg>';
    }
    function fieldHtml(f, v, pre) {
      var id = pre + f.k;
      if (f.t === 'chk') return '<label class="ck"><input type="checkbox" data-f="' + id + '"' + (v ? ' checked' : '') + '> ' + esc(f.l) + '</label>';
      if (f.t === 'sel') return '<label>' + esc(f.l) + '</label><select data-f="' + id + '">' + f.o.map(function (o) { return '<option' + (String(v || '') === o ? ' selected' : '') + ' value="' + esc(o) + '">' + esc(o || '—') + '</option>'; }).join('') + '</select>';
      if (f.t === 'area') return '<label>' + esc(f.l) + '</label><textarea data-f="' + id + '" placeholder="' + esc(f.ph || '') + '" spellcheck="false" autocapitalize="none">' + esc(v || '') + '</textarea>';
      if (f.t === 'rules') {
        var rs = v || [];
        return '<label>' + esc(f.l) + '</label>' + rs.map(function (r, i) {
          return '<div class="rl"><select data-r="' + i + ':s">' + ['any'].concat(ZONES.slice(1)).map(function (z) { return '<option' + ((r.s || 'any') === z ? ' selected' : '') + '>' + z + '</option>'; }).join('') + '</select>' +
            '<select data-r="' + i + ':d">' + ['any'].concat(ZONES.slice(1)).map(function (z) { return '<option' + ((r.d || 'any') === z ? ' selected' : '') + '>' + z + '</option>'; }).join('') + '</select>' +
            '<input type="text" data-r="' + i + ':p" value="' + esc(r.p || 'any') + '" placeholder="443 or 80,443">' +
            '<select data-r="' + i + ':a"><option' + (r.a === 'allow' ? ' selected' : '') + '>allow</option><option' + (r.a === 'deny' ? ' selected' : '') + '>deny</option></select>' +
            '<button class="btn sm ghost" data-ru="' + i + '" title="Move up">↑</button><button class="btn sm ghost" data-rx="' + i + '" title="Delete">✕</button></div>';
        }).join('') + '<div class="small muted">src · dst · port(s) · action</div><button class="btn sm" data-ra="1" style="margin-top:6px">＋ Rule</button>';
      }
      return '<label>' + esc(f.l) + '</label><input type="text" data-f="' + id + '" value="' + esc(v || '') + '" placeholder="' + esc(f.ph || '') + '" autocomplete="off" autocapitalize="none" spellcheck="false">';
    }
    function pick(list, allow) { return allow ? list.filter(function (f) { return allow.indexOf(f.k) >= 0; }) : (ms.sandbox ? list : []); }
    function panel() {
      if (!sel) { pn.innerHTML = '<span class="muted small">Tap a device or a cable to configure it. ' + (ms.noAdd ? '' : 'Add parts from the palette above. ') + 'Press Connect, then tap two devices to cable them.</span>' + (isMouse ? '<div class="small muted" style="margin-top:6px">Drag devices to move them.</div>' : '<div class="small muted" style="margin-top:6px">To move a device: tap it, then tap an empty spot. Swipe the board sideways to see all of it.</div>'); return; }
      var h = '';
      if (sel.d) {
        var d = byId(sel.d), T = TYPES[d.t], fl = pick(FIELDS[d.t] || [], ms.fields && ms.fields[d.t]);
        h += '<div class="tag">' + esc(T.n) + '</div>' + (d.fixed ? '<h3 style="margin:4px 0">' + esc(d.name) + '</h3>' : '<label>Name</label><input type="text" data-name="1" value="' + esc(d.name) + '" autocomplete="off">');
        h += fl.length ? fl.map(function (f) { return fieldHtml(f, d.c[f.k], 'c:'); }).join('') : '<p class="small muted">Nothing to configure on this one for this mission.</p>';
        h += '<div class="row" style="margin-top:12px;gap:6px">' + (d.fixed ? '' : '<button class="btn sm ghost" data-del="1">Delete</button>') + '<span class="grow"></span><button class="btn sm" data-done="1">Done</button></div>';
      } else {
        var l = lnk(sel.l), A = byId(l.a), B = byId(l.b);
        h += '<div class="tag">Cable</div><h3 style="margin:4px 0">' + esc(A.name) + ' ↔ ' + esc(B.name) + '</h3>' + (l.note ? '<p class="small" style="color:var(--lock);margin:0">' + esc(l.note) + '</p>' : '');
        h += fieldHtml({ k: 'm', l: 'Medium', t: 'sel', o: [''].concat(MEDIA) }, l.m, 'l:');
        if (ms.lacp) h += fieldHtml({ k: 'lacp', l: 'Bundle with LACP (802.3ad)', t: 'chk' }, l.lacp, 'l:');
        [A, B].forEach(function (D2) {
          var allow = ms.epf ? ms.epf[D2.t] : undefined; if (ms.epf && allow === undefined) return;
          var ef = pick(EPF[D2.t] || [], allow); if (!ef.length) return;
          h += '<h4>' + esc(D2.name) + '\'s port</h4>' + ef.map(function (f) { return fieldHtml(f, (l.e[D2.id] || {})[f.k], 'e:' + D2.id + ':'); }).join('');
        });
        h += '<div class="row" style="margin-top:12px;gap:6px">' + (l.fixed ? '' : '<button class="btn sm ghost" data-del="1">Delete cable</button>') + '<span class="grow"></span><button class="btn sm" data-done="1">Done</button></div>';
      }
      pn.innerHTML = h;
    }
    function setVal(key, v) {
      var p = key.split(':');
      if (p[0] === 'c') byId(sel.d).c[p[1]] = v;
      else if (p[0] === 'l') lnk(sel.l)[p[1]] = v;
      else if (p[0] === 'e') { var l = lnk(sel.l); l.e[p[1]] = l.e[p[1]] || {}; l.e[p[1]][p[2]] = v; }
      persist(); board();
    }
    pn.addEventListener('input', function (e) {
      var t = e.target;
      if (t.dataset.name) { var d = byId(sel.d); d.name = t.value.slice(0, 16) || d.name; persist(); board(); return; }
      if (t.dataset.f && t.type !== 'checkbox' && t.tagName !== 'SELECT') setVal(t.dataset.f, t.value);
    });
    pn.addEventListener('change', function (e) {
      var t = e.target;
      if (t.dataset.f && t.type === 'checkbox') setVal(t.dataset.f, t.checked);
      else if (t.dataset.f && t.tagName === 'SELECT') setVal(t.dataset.f, t.value);
      else if (t.dataset.r) { var p = t.dataset.r.split(':'), d = byId(sel.d); d.c.rules[+p[0]][p[1]] = t.value; persist(); }
    });
    pn.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.done) { sel = null; board(); panel(); return; }
      if (b.dataset.del) {
        if (sel.d) { var id = sel.d; N.d = N.d.filter(function (d) { return d.id !== id; }); N.l = N.l.filter(function (l) { return l.a !== id && l.b !== id; }); }
        else { var lid = sel.l; N.l = N.l.filter(function (l) { return l.id !== lid; }); }
        sel = null; persist(); pal(); board(); panel(); return;
      }
      var d = sel && sel.d && byId(sel.d);
      if (b.dataset.ra) { d.c.rules = d.c.rules || []; d.c.rules.push({ s: 'any', d: 'any', p: 'any', a: 'allow' }); persist(); panel(); return; }
      if (b.dataset.ru) { var i = +b.dataset.ru; if (i > 0) { var r = d.c.rules.splice(i, 1)[0]; d.c.rules.splice(i - 1, 0, r); persist(); panel(); } return; }
      if (b.dataset.rx) { d.c.rules.splice(+b.dataset.rx, 1); persist(); panel(); return; }
    });

    m.querySelector('#pal').addEventListener('click', function (e) {
      var b = e.target.closest('[data-add]'); if (!b) return;
      var t = b.dataset.add, sp = free(); if (!sp) { api.toast('The board is full. Delete something first.'); return; }
      var n = N.d.filter(function (d) { return d.t === t; }).length + 1, pre = { router: 'R', firewall: 'FW-', sw: 'SW-', l3: 'CORE-', ap: 'AP-', server: 'SRV-', pc: 'PC-', laptop: 'LAP-', printer: 'PRN-', phone: 'PHONE-', camera: 'CAM-', isp: 'ISP-', ids: 'IPS-', lb: 'LB-' }[t] || t;
      var name = pre + n; while (N.d.some(function (d) { return d.name.toLowerCase() === name.toLowerCase(); })) name = pre + (++n);
      var d = { id: uid('n'), t: t, name: name, x: sp.x, y: sp.y, c: {} }; N.d.push(d); sel = { d: d.id }; persist(); pal(); board(); panel();
    });
    m.querySelector('#cn').onclick = function () { linking = linking ? null : ''; hint.textContent = linking === null ? '' : 'Connect: tap the first device.'; m.querySelector('#cn').classList.toggle('pri', linking !== null); board(); };
    m.querySelector('#rs').onclick = function () {
      var b = m.querySelector('#rs'); if (!b.dataset.arm) { b.dataset.arm = 1; b.textContent = 'Tap again to reset'; setTimeout(function () { if (b.isConnected) { b.textContent = 'Reset'; delete b.dataset.arm; } }, 3000); return; }
      N = clone(ms.start); sel = null; linking = null; persist(); pal(); board(); panel(); m.querySelector('#res').innerHTML = '<span class="muted small">Press Check to grade your build.</span>';
    };
    if (ms.check) m.querySelector('#ck').onclick = function () { grade(); };

    // board interaction: tap to select, tap empty to move, drag with a mouse, Connect mode links two devices
    var isMouse = window.matchMedia && window.matchMedia('(pointer:fine)').matches, drag = null;
    function svgPt(e) { var sv = brd.querySelector('svg'), r = sv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (COLS * CW) / r.width, y: (e.clientY - r.top) * (ROWS * CH) / r.height }; }
    function cellAt(p) { return { x: Math.max(0, Math.min(COLS - 1, Math.floor(p.x / CW))), y: Math.max(0, Math.min(ROWS - 1, Math.floor(p.y / CH))) }; }
    brd.addEventListener('pointerdown', function (e) {
      var g = e.target.closest('[data-d]');
      if (g && linking === null && e.pointerType === 'mouse') { drag = { id: g.dataset.d, moved: false, sx: e.clientX, sy: e.clientY }; }
    });
    brd.addEventListener('pointermove', function (e) {
      if (!drag) return; if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) < 6 && !drag.moved) return;
      drag.moved = true; var c = cellAt(svgPt(e)), d = byId(drag.id);
      if (!N.d.some(function (o) { return o !== d && o.x === c.x && o.y === c.y; }) && (d.x !== c.x || d.y !== c.y)) { d.x = c.x; d.y = c.y; board(); }
    });
    window.addEventListener('pointerup', function up() { if (!brd.isConnected) { window.removeEventListener('pointerup', up); return; } if (drag && drag.moved) { persist(); drag.done = true; } setTimeout(function () { drag = null; }, 0); });
    brd.addEventListener('click', function (e) {
      if (drag && drag.moved) return;
      var g = e.target.closest('[data-d]'), ln = e.target.closest('[data-l]');
      if (linking !== null) {
        if (!g) return;
        if (linking === '') { linking = g.dataset.d; hint.textContent = 'Connect: now tap the second device.'; board(); return; }
        if (linking === g.dataset.d) { linking = ''; hint.textContent = 'Connect: tap the first device.'; board(); return; }
        var l = { id: uid('c'), a: linking, b: g.dataset.d, m: 'Cat6', e: {} }; N.l.push(l); linking = null; m.querySelector('#cn').classList.remove('pri');
        hint.textContent = 'Cabled with Cat6. Set the medium and port settings in the cable panel.'; sel = { l: l.id }; persist(); board(); panel(); return;
      }
      if (g) { var id = g.dataset.d; sel = sel && sel.d === id ? null : { d: id }; board(); panel(); return; }
      if (ln) { sel = { l: ln.dataset.l }; board(); panel(); return; }
      if (sel && sel.d) { var c = cellAt(svgPt(e)), d = byId(sel.d); if (!N.d.some(function (o) { return o.x === c.x && o.y === c.y; })) { d.x = c.x; d.y = c.y; persist(); board(); return; } }
      sel = null; board(); panel();
    });

    function grade() {
      var res = ms.check(N, H(N)), req = res.filter(function (r) { return !r.opt; }), opt = res.filter(function (r) { return r.opt; });
      var pass = req.every(function (r) { return r.ok; }), oo = opt.filter(function (r) { return r.ok; }).length;
      var stars = pass ? 1 + Math.round(2 * oo / Math.max(1, opt.length)) : 0;
      if (stars > (rec.best || 0)) { rec.best = stars; persist(); m.querySelector('.stars').textContent = starStr(stars); }
      var h = '<h3 style="margin:0 0 6px">' + (pass ? '✓ Passed ' + '<span class="stars">' + starStr(stars) + '</span>' : req.filter(function (r) { return r.ok; }).length + ' / ' + req.length + ' checks') + '</h3><ul>' +
        res.map(function (r) { return '<li><span style="color:var(' + (r.ok ? '--ok' : (r.opt ? '--muted' : '--bad')) + ')">' + (r.ok ? '✓' : (r.opt ? '○' : '✗')) + '</span> ' + esc(r.t) + (r.ok ? '' : '<div class="h">' + esc(r.hint) + '</div>') + '</li>'; }).join('') + '</ul>';
      if (pass && ms.debrief) {
        h += '<h3 style="margin:14px 0 4px">Interview: say it out loud</h3>' + ms.debrief.q.map(function (q) { return '<details><summary>' + esc(q[0]) + '</summary><p class="small">' + esc(q[1]) + '</p></details>'; }).join('') +
          '<h3 style="margin:14px 0 4px">Exam traps</h3><ul>' + ms.debrief.trap.map(function (t) { return '<li class="small">⚠ ' + esc(t) + '</li>'; }).join('') + '</ul>';
        var i = M.indexOf(ms), nx = M[i + 1];
        if (nx) h += '<button class="btn pri" data-go="#build/' + nx.id + '" style="margin-top:10px">Next: ' + esc(nx.title) + ' →</button>';
      }
      var r = m.querySelector('#res'); r.innerHTML = h; r.hidden = false;
      if (window.innerWidth < 1000) r.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    pal(); board(); panel();
  }
})();
