/* Cheat sheets, ports (exam + on the job) and the quick flashcard decks.
   Adds three tools and pushes every deck card into its N10-009 objective's Cards tab. */
(function () {
  var T = window.NET_TOOLS;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function shuf(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.random() * (i + 1) | 0, t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function ls(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } }

  var css = document.createElement('style');
  css.textContent =
    '.cs table{border-collapse:collapse;width:100%;font-size:.88rem;margin:.4em 0 1em}.cs th,.cs td{border:1px solid var(--line);padding:6px 8px;text-align:left;vertical-align:top}.cs th{background:var(--panel2);color:var(--muted);font:600 12px var(--mono)}' +
    '.cs td.n{font-family:var(--mono);color:var(--acc);white-space:nowrap}.cs h3{margin:16px 0 6px}.cs .lead{color:var(--muted);margin:4px 0 10px}.cs .wrapx{overflow-x:auto}' +
    '.cs .grp{display:inline-block;font:600 10px var(--mono);border-radius:999px;padding:1px 7px;border:1px solid var(--line2);white-space:nowrap}.cs .grp.ex{color:var(--accInk);background:var(--acc);border-color:var(--acc)}.cs .grp.al{color:var(--lock);border-color:rgba(245,185,66,.5)}.cs .grp.jb{color:var(--info);border-color:rgba(106,169,255,.5)}.cs .grp.sp{color:#c4a7ff;border-color:rgba(167,139,250,.55)}' +
    '.cs .in{width:100%;background:#070b10;border:1px solid var(--line2);border-radius:10px;padding:10px 12px;color:var(--text);font:inherit;font-family:var(--mono)}' +
    '.dk .card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px;min-height:220px;display:flex;flex-direction:column;gap:12px}' +
    '.dk .q{font-weight:700;font-size:1.25rem;line-height:1.3}.dk .a{border-left:3px solid var(--acc);padding:4px 0 4px 12px;white-space:pre-line}' +
    '.dk .opts{display:grid;gap:8px}.dk .opts button{text-align:left;border:1px solid var(--line2);background:var(--bg2);color:var(--text);border-radius:10px;padding:10px 12px;font:14px/1.4 var(--mono);white-space:pre-line;cursor:pointer}' +
    '.dk .opts button.r{border-color:var(--ok);background:rgba(61,220,132,.12)}.dk .opts button.w{border-color:var(--bad);background:rgba(242,85,90,.12)}' +
    '.dk .ctl{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px}.dk .stat{font:600 12px var(--mono);color:var(--muted)}';
  document.head.appendChild(css);

  // ---------- deck data (from the Net+ Flashcard Console + Phil's exam-1 misses) ----------
  // [deck, prompt, answer, objective]
  var DN = { wifi: 'Wi-Fi', ports: 'Ports', route: 'Routing', trouble: 'Troubleshooting', mon: 'Syslog/SNMP', cable: 'Cables', exam: 'Exam 1 misses' };
  var D = [
    ['wifi', '802.11a: band and max speed?', '5 GHz only · 54 Mbps', '2.3'],
    ['wifi', '802.11b: band and max speed?', '2.4 GHz only · 11 Mbps', '2.3'],
    ['wifi', '802.11g: band and max speed?', '2.4 GHz only · 54 Mbps', '2.3'],
    ['wifi', '802.11n: Wi-Fi name, band(s), max speed?', 'Wi-Fi 4 · 2.4 + 5 GHz · 600 Mbps', '2.3'],
    ['wifi', '802.11ac: Wi-Fi name, band(s), speed?', 'Wi-Fi 5 · 5 GHz ONLY · multi-Gbps (Dion: ~1.7 Gbps)', '2.3'],
    ['wifi', '802.11ax: Wi-Fi name, band(s), speed?', 'Wi-Fi 6 · 2.4 + 5 GHz (6E adds 6 GHz) · ~9.6 Gbps', '2.3'],
    ['wifi', 'Which amendment adds DFS and TPC to avoid radar?', '802.11h', '2.3'],
    ['wifi', 'Which amendment adds QoS to Wi-Fi?', '802.11e', '2.3'],
    ['wifi', 'Which amendment defines WPA2 security?', '802.11i', '2.3'],
    ['wifi', 'One network name shared by many APs on one distribution system?', 'ESSID (lets clients roam)', '2.3'],
    ['wifi', 'What is a BSSID?', 'The MAC address of one AP radio', '2.3'],
    ['wifi', 'Non-overlapping 2.4 GHz channels?', '1, 6 and 11', '2.3'],
    ['wifi', 'Best band for range, old building, mixed old devices?', '2.4 GHz: longer range, better through walls', '2.3'],
    ['wifi', 'What is band steering?', 'A feature pushing capable clients from 2.4 to 5 GHz. Not a band.', '2.3'],
    ['wifi', 'What do devices need to use 6 GHz?', 'Wi-Fi 6E support', '2.3'],
    ['ports', 'FTP', '20/21 TCP (secure: SFTP 22 or FTPS 989/990)', '1.4'],
    ['ports', 'SSH / SFTP / SCP', '22 TCP', '1.4'],
    ['ports', 'Telnet', '23 TCP (insecure → use SSH 22)', '1.4'],
    ['ports', 'SMTP', '25 TCP', '1.4'],
    ['ports', 'SMTPS / SMTP submission', '587 is what CompTIA calls SMTPS on N10-009 (submission with STARTTLS). 465 is implicit-TLS SMTPS in the real world.', '1.4'],
    ['ports', 'DNS', '53 · UDP for queries, TCP for zone transfers', '1.4'],
    ['ports', 'DHCP', '67 server / 68 client · UDP', '1.4'],
    ['ports', 'TFTP', '69 UDP', '1.4'],
    ['ports', 'HTTP / HTTPS', '80 / 443 TCP', '1.4'],
    ['ports', 'POP3 / POP3S', '110 / 995', '1.4'],
    ['ports', 'NTP', '123 UDP', '1.4'],
    ['ports', 'IMAP / IMAPS', '143 / 993', '1.4'],
    ['ports', 'SNMP', '161 polling / 162 traps · UDP', '1.4'],
    ['ports', 'LDAP / LDAPS', '389 / 636', '1.4'],
    ['ports', 'SMB', '445 TCP', '1.4'],
    ['ports', 'Syslog', '514 UDP', '1.4'],
    ['ports', 'Microsoft SQL Server', '1433 TCP', '1.4'],
    ['ports', 'MySQL', '3306 TCP', '1.4'],
    ['ports', 'RDP', '3389 TCP', '1.4'],
    ['ports', 'SIP / SIP over TLS', '5060 / 5061', '1.4'],
    ['ports', 'Kerberos', '88 TCP/UDP (Windows domain logons)', '1.4'],
    ['ports', 'NetBIOS (name / datagram / session)', '137 UDP / 138 UDP / 139 TCP', '1.4'],
    ['ports', 'RADIUS', '1812 auth / 1813 accounting · UDP', '1.4'],
    ['ports', 'TACACS+', '49 TCP', '1.4'],
    ['ports', 'IPsec IKE / NAT-T', '500 / 4500 · UDP', '1.4'],
    ['ports', 'LPR/LPD printing', '515 TCP', '1.4'],
    ['ports', 'Oracle database', '1521 TCP', '1.4'],
    ['ports', 'PostgreSQL', '5432 TCP', '1.4'],
    ['ports', 'Syslog over TLS', '6514 TCP', '1.4'],
    ['ports', 'Microsoft RPC endpoint mapper', '135 TCP', '1.4'],
    ['ports', 'FTPS (FTP over TLS)', '989 / 990 TCP', '1.4'],
    ['ports', 'DNS over TLS', '853 TCP', '1.4'],
    ['route', 'OSPF: type, metric, admin distance?', 'Link-state, open standard · cost (bandwidth) · AD 110', '2.1'],
    ['route', 'EIGRP: type, metric, admin distance?', 'Advanced distance-vector (hybrid), Cisco · bandwidth + delay · AD 90', '2.1'],
    ['route', 'RIP: type, metric, limit, admin distance?', 'Distance-vector · hop count · max 15 hops · AD 120', '2.1'],
    ['route', 'Does RIPv1 support VLSM?', 'No. RIPv1 is classful. RIPv2, OSPF and EIGRP do.', '2.1'],
    ['route', 'BGP: type, use, admin distance?', 'Path-vector EGP · between autonomous systems / the internet · eBGP 20, iBGP 200', '2.1'],
    ['route', 'Best IGP for a large multi-vendor enterprise?', 'OSPF: open, scales with areas, fast convergence, VLSM', '2.1'],
    ['route', 'Admin distances: connected, static, eBGP, EIGRP, OSPF, RIP, iBGP?', '0 · 1 · 20 · 90 · 110 · 120 · 200 (lower = more trusted)', '2.1'],
    ['route', 'Route selection order?', '1. Longest prefix match\n2. Administrative distance (between protocols)\n3. Metric (within one protocol)', '2.1'],
    ['route', 'Value you change to make subnets smaller or larger?', 'Prefix length (subnet mask)', '1.7'],
    ['route', 'Value you change so one protocol prefers a better path?', 'Metric', '2.1'],
    ['route', 'What is the default route and what happens without it?', '0.0.0.0/0 · traffic to unknown destinations is dropped', '2.1'],
    ['route', 'Virtual interface on one physical port, one per VLAN?', 'Subinterface (router on a stick)', '2.1'],
    ['route', 'FHRPs that share a virtual gateway IP: open vs Cisco?', 'VRRP (open) · HSRP (Cisco)', '2.1'],
    ['route', 'One IP shared by many servers behind a load balancer?', 'Virtual IP (VIP)', '2.1'],
    ['trouble', 'Troubleshooting step 1?', 'Identify the problem', '5.1'],
    ['trouble', 'Troubleshooting step 2?', 'Establish a theory of probable cause', '5.1'],
    ['trouble', 'Troubleshooting step 3?', 'Test the theory to determine the cause', '5.1'],
    ['trouble', 'Troubleshooting step 4?', 'Establish a plan of action and identify potential effects', '5.1'],
    ['trouble', 'Troubleshooting step 5?', 'Implement the solution or escalate', '5.1'],
    ['trouble', 'Troubleshooting step 6?', 'Verify full system functionality and implement preventive measures', '5.1'],
    ['trouble', 'Troubleshooting step 7?', 'Document findings, actions, outcomes and lessons learned', '5.1'],
    ['trouble', 'Nmap flag: OS detection?', '-O', '5.5'],
    ['trouble', 'Nmap flag: TCP connect scan / SYN scan / UDP scan / version?', '-sT · -sS · -sU · -sV', '5.5'],
    ['trouble', 'CLI tool that writes a pcap file?', 'tcpdump', '5.5'],
    ['trouble', 'Vendor-neutral neighbor discovery protocol?', 'LLDP (CDP is Cisco\'s)', '5.5'],
    ['trouble', 'Port shows down but cable and SFP are fine. Likely cause?', 'Port is administratively down (shutdown)', '5.2'],
    ['trouble', 'Choppy VoIP during peak hours: fix?', 'QoS to prioritize voice', '5.4'],
    ['trouble', 'Calls drop as the user walks between APs?', 'Roaming misconfiguration', '5.4'],
    ['mon', 'Syslog levels 0 to 7?', '0 Emergency · 1 Alert · 2 Critical · 3 Error\n4 Warning · 5 Notice · 6 Informational · 7 Debug\n(Every Awesome Cisco Engineer Will Need Ice-cream Daily)', '3.2'],
    ['mon', 'Syslog level for "system unusable"?', '0, Emergency (lower is worse)', '3.2'],
    ['mon', 'SNMP trap with one OID and its value?', 'Granular trap', '3.2'],
    ['mon', 'SNMP trap with the full list of variables and values?', 'Verbose trap', '3.2'],
    ['mon', 'OID vs MIB?', 'OID = one variable · MIB = the dictionary that translates OIDs', '3.2'],
    ['mon', 'Which SNMP version adds encryption?', 'SNMPv3', '3.2'],
    ['mon', 'Main downside of anomaly-based alerting?', 'False positives', '3.2'],
    ['mon', 'Best way to get visibility into network events?', 'Syslog collector feeding a SIEM', '3.2'],
    ['mon', 'Diagram showing information flow between devices?', 'Logical diagram (physical = where things sit)', '3.1'],
    ['mon', 'What requires a maintenance window?', 'Any change to PRODUCTION gear, even a minor upgrade', '3.1'],
    ['cable', 'PC to switch?', 'Straight-through (patch)', '1.5'],
    ['cable', 'Like device to like device on older gear?', 'Crossover (auto-MDIX handles this now)', '1.5'],
    ['cable', 'Laptop to a router console port?', 'Rollover (console) cable', '1.5'],
    ['cable', 'CAT5 / CAT5e / CAT6 / CAT6a speeds?', '100 Mbps · 1 Gbps · 1 Gbps (10G to ~55 m) · 10 Gbps at 100 m', '1.5'],
    ['cable', 'Cheapest cable for at least 750 Mbps?', 'CAT5e', '1.5'],
    ['cable', 'Cable for a high-EMI area?', 'STP (shielded twisted pair)', '1.5'],
    ['cable', 'Multimode SR vs single-mode LR?', 'SR: 850 nm, short runs in buildings\nLR: 1310 nm, long runs between sites', '1.5'],
    ['cable', 'Fiber link down after swapping one SFP?', 'Transceiver mismatch: both ends must match', '5.2'],
    ['cable', 'Can EMI cause a fiber problem?', 'No. Fiber is immune; EMI is copper only.', '5.2'],
    ['cable', 'Signal weakens over distance?', 'Attenuation (copper limit is 100 m)', '5.2'],
    ['cable', 'Signal bleeding between pairs, often from untwisting?', 'Crosstalk', '5.2'],
    ['cable', 'Only pins 4 and 5 punched down?', 'POTS (phone line)', '2.4'],
    ['cable', 'Punch-down block for Cat5e/6 data?', '110 block (66 block = older phone)', '2.4'],
    ['cable', 'Device that distributes power to racks?', 'PDU', '2.4'],
    ['cable', 'Most important rack install consideration?', 'Proper airflow (front-to-back)', '2.4'],
    ['exam', 'Snort as an IDS matches a rule. What happens?', 'Logs it, finishes checking rules, lets the packet pass. IDS never blocks; only IPS does.', '1.2'],
    ['exam', 'Topology with central control that isolates faults to one device?', 'Star', '1.6'],
    ['exam', 'Email moved to Gmail / Google Workspace: cloud model?', 'SaaS', '1.3'],
    ['exam', 'Cloud feature with rules for traffic to VMs and subnets?', 'Network Security Groups (IAM = who, NSG = traffic)', '1.3'],
    ['exam', 'One sender, one receiver?', 'Unicast', '1.4'],
    ['exam', 'Private circuit between sites, usually fiber, under contract?', 'Leased line', '1.6'],
    ['exam', 'IEEE standard for VLAN tagging?', '802.1Q (802.1X = port auth, 802.1D = STP, 802.3af = PoE)', '2.2'],
    ['exam', 'Prioritize phone traffic on access ports?', 'Configure the voice VLAN on those ports', '2.2'],
    ['exam', 'Resolver fetches the full answer for the client?', 'Recursive lookup', '3.4'],
    ['exam', 'Attack that kicks clients off Wi-Fi with spoofed frames?', 'Deauthentication attack', '4.2'],
    ['exam', 'Someone is let in WITH the insider\'s consent?', 'Piggybacking (without consent = tailgating)', '4.2'],
    ['exam', 'Limit which MACs can use a switch port?', 'Port security', '4.3'],
    ['exam', 'Block websites by address?', 'URL filtering', '4.3'],
    ['exam', 'Cisco AAA, TCP 49, encrypts whole payload?', 'TACACS+ (RADIUS: UDP 1812/1813, encrypts password only)', '4.1'],
    ['exam', 'Keep restore-ready device configs?', 'Regularly updated and verified backups in a secure location', '3.3'],
    ['exam', 'Root cause of a bad switch-to-switch link (not STP)?', 'Cable quality or type', '5.2']
  ];

  // ---------- ports: exam list, also asked, on the job ----------
  // [port, proto, service, group, note]   group: ex = on the N10-009 objective list, al = older lists / Sec+ / practice tests, jb = on the job
  var P = [
    ['20/21', 'TCP', 'FTP (data / control)', 'ex', 'Clear text. Replace with SFTP (22) or FTPS (989/990).'],
    ['22', 'TCP', 'SSH, SFTP, SCP', 'ex', 'Secure remote admin and file copy. Telnet\'s replacement.'],
    ['23', 'TCP', 'Telnet', 'ex', 'Clear-text admin. A finding on every audit; disable it.'],
    ['25', 'TCP', 'SMTP', 'ex', 'Server-to-server mail relay.'],
    ['53', 'UDP/TCP', 'DNS', 'ex', 'UDP for queries, TCP for zone transfers and big answers.'],
    ['67/68', 'UDP', 'DHCP (server / client)', 'ex', 'Broadcast DORA. Needs a relay (ip helper-address) to cross a router.'],
    ['69', 'UDP', 'TFTP', 'ex', 'No auth. Used for phone configs and switch firmware.'],
    ['80', 'TCP', 'HTTP', 'ex', 'Clear-text web.'],
    ['123', 'UDP', 'NTP', 'ex', 'Time sync. Kerberos fails past 5 minutes of skew.'],
    ['161/162', 'UDP', 'SNMP (polling / traps)', 'ex', 'Use SNMPv3 for auth and encryption. Same ports.'],
    ['389', 'TCP/UDP', 'LDAP', 'ex', 'Directory queries. Binds are clear text without TLS.'],
    ['443', 'TCP', 'HTTPS', 'ex', 'TLS web. Also DNS over HTTPS and most SaaS.'],
    ['445', 'TCP', 'SMB', 'ex', 'Windows file shares. Never expose to the internet.'],
    ['514', 'UDP', 'Syslog', 'ex', 'Log forwarding to a collector or SIEM.'],
    ['587', 'TCP', 'SMTPS (CompTIA\'s label) / submission', 'ex', 'Client mail sending with STARTTLS. N10-009 calls 587 SMTPS; the Sec+ list says 465. Know both.'],
    ['636', 'TCP', 'LDAPS', 'ex', 'LDAP over TLS.'],
    ['1433', 'TCP', 'Microsoft SQL Server', 'ex', 'Should only be reachable from the app tier.'],
    ['3389', 'TCP/UDP', 'RDP', 'ex', 'Windows remote desktop. Put it behind a VPN or gateway.'],
    ['5060/5061', 'TCP/UDP', 'SIP / SIP over TLS', 'ex', 'VoIP call setup. Voice itself rides RTP.'],
    ['110 / 995', 'TCP', 'POP3 / POP3S', 'al', 'Not on N10-009\'s list but still in practice tests. Secure mail ports start with 99.'],
    ['143 / 993', 'TCP', 'IMAP / IMAPS', 'al', 'Same: older lists and Sec+.'],
    ['465', 'TCP', 'SMTPS (implicit TLS)', 'al', 'The real-world SMTPS port, and the one the Sec+ list uses.'],
    ['989/990', 'TCP', 'FTPS', 'al', 'FTP over TLS.'],
    ['3306', 'TCP', 'MySQL', 'al', 'Was on N10-008.'],
    ['515', 'TCP', 'LPR/LPD (line printer)', 'al', 'Legacy print spooling. On the Sec+ port list.'],
    ['1521', 'TCP', 'Oracle DB (SQL*Net)', 'al', ''],
    ['88', 'TCP/UDP', 'Kerberos', 'al', 'Active Directory logons. Needs good time (NTP).'],
    ['1812/1813', 'UDP', 'RADIUS (auth / accounting)', 'al', '802.1X, VPN and Wi-Fi Enterprise auth. Encrypts the password only. Legacy 1645/1646.'],
    ['49', 'TCP', 'TACACS+', 'al', 'Device admin AAA. Encrypts the whole payload.'],
    ['500 / 4500', 'UDP', 'IKE / IPsec NAT-T', 'al', 'IPsec VPN setup. 4500 when NAT sits in the path.'],
    ['179', 'TCP', 'BGP', 'al', 'Peering between autonomous systems.'],
    ['135', 'TCP', 'Microsoft RPC endpoint mapper', 'jb', 'AD, WMI and remote management. Firewall-rule headache #1.'],
    ['137–139', 'UDP/TCP', 'NetBIOS (name, datagram, session)', 'jb', 'Legacy Windows sharing. Block at the edge.'],
    ['464', 'TCP/UDP', 'Kerberos password change', 'jb', 'Shows up in AD firewall rules.'],
    ['3268/3269', 'TCP', 'AD Global Catalog (LDAP / LDAPS)', 'jb', 'Forest-wide searches. "Login slow at branch" tickets.'],
    ['5985/5986', 'TCP', 'WinRM (HTTP / HTTPS)', 'jb', 'PowerShell remoting.'],
    ['5900', 'TCP', 'VNC', 'jb', 'Remote desktop, weak by default.'],
    ['8080 / 8443', 'TCP', 'Alternate HTTP / HTTPS', 'jb', 'Proxies, admin consoles, app servers.'],
    ['3128', 'TCP', 'Squid web proxy', 'jb', ''],
    ['1194', 'UDP/TCP', 'OpenVPN', 'jb', ''],
    ['51820', 'UDP', 'WireGuard', 'jb', ''],
    ['1701 / 1723', 'UDP / TCP', 'L2TP / PPTP', 'jb', 'PPTP is broken; L2TP rides inside IPsec.'],
    ['9100 / 631', 'TCP', 'Raw printing (JetDirect) / IPP', 'jb', 'Printer tickets. 9100 is the usual "can\'t print" firewall miss.'],
    ['2049', 'TCP/UDP', 'NFS', 'jb', 'Linux file shares and VMware datastores.'],
    ['3260', 'TCP', 'iSCSI', 'jb', 'Block storage over IP. Usually its own VLAN with jumbo frames.'],
    ['6514', 'TCP', 'Syslog over TLS', 'jb', 'Encrypted log forwarding.'],
    ['2055 / 4739', 'UDP', 'NetFlow / IPFIX', 'jb', 'Flow export to a collector (common defaults; configurable).'],
    ['546/547', 'UDP', 'DHCPv6 (client / server)', 'jb', ''],
    ['853', 'TCP', 'DNS over TLS', 'jb', ''],
    ['5353', 'UDP', 'mDNS (Bonjour)', 'jb', 'AirPlay and printer discovery; does not cross VLANs without a gateway.'],
    ['1900', 'UDP', 'SSDP / UPnP', 'jb', 'Disable on edge devices.'],
    ['5432', 'TCP', 'PostgreSQL', 'jb', ''],
    ['6379 / 27017', 'TCP', 'Redis / MongoDB', 'jb', 'Classic "left open to the internet" breaches.'],
    ['2375 / 2376', 'TCP', 'Docker API (clear / TLS)', 'jb', 'Never expose 2375.'],
    ['6443', 'TCP', 'Kubernetes API server', 'jb', ''],
    ['3333', 'TCP', 'Crypto-mining pool (Stratum, common)', 'jb', 'A server talking out to it = cryptojacking indicator (Sec+ 2.4).'],
    ['10000–20000 (typical)', 'UDP', 'RTP voice media', 'jb', 'Range is set by the phone system (Cisco uses 16384–32767). QoS marks it EF.']
  ];
  var PROTO = [['1', 'ICMP', 'ping, traceroute replies, unreachables'], ['6', 'TCP', ''], ['17', 'UDP', ''], ['47', 'GRE', 'tunnels (often under IPsec)'], ['50', 'ESP', 'IPsec encryption'], ['51', 'AH', 'IPsec authentication only (breaks with NAT)'], ['88', 'EIGRP', ''], ['89', 'OSPF', 'not a TCP/UDP port'], ['112', 'VRRP', 'HSRP instead uses UDP 1985']];
  var PAIRS = [['Web', 'HTTP 80', 'HTTPS 443'], ['Remote shell', 'Telnet 23', 'SSH 22'], ['File transfer', 'FTP 20/21', 'SFTP 22 (over SSH), FTPS 989/990'], ['Mail retrieval', 'IMAP 143', 'IMAPS 993'], ['Mail retrieval', 'POP3 110', 'POP3S 995'], ['Mail sending', 'SMTP 25', 'SMTPS 587 on the exam (465 implicit TLS)'], ['Directory', 'LDAP 389', 'LDAPS 636'], ['Network management', 'SNMPv1/v2c 161/162', 'SNMPv3 (same ports, adds encryption)'], ['Logging', 'Syslog 514/UDP', 'Syslog over TLS 6514'], ['VoIP signaling', 'SIP 5060', 'SIP over TLS 5061']];
  var GN = { ex: 'Exam list', al: 'Also asked', jb: 'On the job' };
  // ports from the Sec+ console's port table and Sec+ lessons
  var SECP = ['20/21', '22', '23', '25', '53', '67/68', '69', '80', '88', '110 / 995', '123', '137–139', '143 / 993', '161/162', '389', '443', '445', '465', '587', '500 / 4500', '514', '515', '636', '1433', '1521', '1812/1813', '3306', '3389', '5432', '5060/5061', '6514', '49', '135', '853', '1701 / 1723', '8080 / 8443', '3333', '989/990'];
  P.forEach(function (p) { p[5] = SECP.indexOf(p[0]) >= 0; });

  function table(head, rows) {
    return '<div class="wrapx"><table><tr>' + head.map(function (h) { return '<th>' + h + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td' + (i === 0 ? ' class="n"' : '') + '>' + c + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div>';
  }
  function ul(a) { return '<ul>' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; }

  // ---------- cheat sheets ----------
  var SHEETS = {
    wifi: { t: 'Wi-Fi', h: function () {
      return '<p class="lead">The trap is the band: b and g are 2.4 GHz only, a and ac are 5 GHz only, n and ax use both.</p>' +
        table(['Standard', 'Wi-Fi name', 'Band', 'Max speed'], [['802.11a', '—', '5 GHz', '54 Mbps'], ['802.11b', '—', '2.4 GHz', '11 Mbps'], ['802.11g', '—', '2.4 GHz', '54 Mbps'], ['802.11n', 'Wi-Fi 4', '2.4 + 5 GHz', '600 Mbps'], ['802.11ac', 'Wi-Fi 5', '5 GHz only', 'Multi-Gbps (Dion: ~1.7 Gbps)'], ['802.11ax', 'Wi-Fi 6 / 6E', '2.4 + 5 GHz (6E adds 6 GHz)', '~9.6 Gbps']]) +
        '<h3>Amendments</h3>' + ul(['<b>802.11h</b>: DFS and TPC so 5 GHz avoids radar', '<b>802.11e</b>: QoS for Wi-Fi', '<b>802.11i</b>: WPA2 security']) +
        '<h3>Terms</h3>' + ul(['<b>SSID</b>: network name on one AP', '<b>ESSID</b>: one name shared by several APs on one distribution system (roaming)', '<b>BSSID</b>: MAC address of one AP radio', '<b>Band steering</b>: pushes capable clients from 2.4 to 5 GHz; a feature, not a band', '<b>2.4 GHz</b>: longer range, better through walls; non-overlapping channels 1, 6, 11', '<b>5 / 6 GHz</b>: faster, shorter range, less congestion; 6 GHz needs Wi-Fi 6E']);
    } },
    ports: { t: 'Ports', h: function () {
      return '<p class="lead">Learn secure and insecure versions as pairs. Both secure mail-retrieval ports start with 99. The full searchable list (exam + on the job) is the <b>Ports: exam + on the job</b> tool.</p>' +
        table(['Service', 'Insecure', 'Secure'], PAIRS.map(function (r) { return [esc(r[0]), esc(r[1]), esc(r[2])]; })) +
        '<h3>The N10-009 list (objective 1.4)</h3>' + table(['Port', 'Proto', 'Service'], P.filter(function (p) { return p[3] === 'ex'; }).map(function (p) { return [esc(p[0]), esc(p[1]), esc(p[2])]; })) +
        '<h3>IP protocol numbers (not ports)</h3>' + table(['#', 'Protocol', 'Note'], PROTO.map(function (r) { return [r[0], r[1], esc(r[2])]; }));
    } },
    route: { t: 'Routing', h: function () {
      return '<p class="lead">OSPF is the default answer for a scalable, open, internal protocol with VLSM. BGP only for routing between organizations or across the internet.</p>' +
        table(['Protocol', 'Type', 'Metric', 'AD', 'Use'], [['OSPF', 'Link-state, open', 'Cost (bandwidth)', '110', 'Enterprise IGP; areas; fast convergence'], ['EIGRP', 'Adv. distance-vector, Cisco', 'Bandwidth + delay', '90', 'Fast, Cisco-centric'], ['RIPv2', 'Distance-vector', 'Hop count, max 15', '120', 'Small networks; slow'], ['RIPv1', 'Distance-vector, classful', 'Hop count, max 15', '120', 'No VLSM'], ['BGP', 'Path-vector (EGP)', 'Path attributes', '20 eBGP / 200 iBGP', 'Between autonomous systems']]) +
        '<h3>How a router chooses, in order</h3><ol><li>Longest prefix match (a /27 beats a /24)</li><li>Administrative distance between protocols (connected 0, static 1, eBGP 20, EIGRP 90, OSPF 110, RIP 120, iBGP 200)</li><li>Metric within one protocol</li></ol>' +
        ul(['<b>Default route 0.0.0.0/0</b>: where unknown traffic goes; without it, nothing leaves', '<b>Subinterface</b>: one per VLAN on one port (router on a stick)', '<b>FHRP</b>: VRRP (open) / HSRP (Cisco) share a virtual gateway IP', '<b>VIP</b>: one address shared by several devices, e.g. behind a load balancer']);
    } },
    trouble: { t: 'Troubleshooting', h: function () {
      return '<p class="lead">Domain 5 is the biggest domain. Know the method in order and the cable fixes cold.</p>' +
        '<ol><li>Identify the problem (gather info, question users, symptoms, what changed, duplicate it)</li><li>Establish a theory of probable cause (question the obvious; OSI top-down or bottom-up)</li><li>Test the theory (if it fails, new theory or escalate)</li><li>Establish a plan of action and identify potential effects</li><li>Implement the solution or escalate</li><li>Verify full system functionality and implement preventive measures</li><li>Document findings, actions, outcomes and lessons learned</li></ol>' +
        table(['Tool', 'What it tells you'], [['ping / traceroute', 'Reachability and the hop where it dies'], ['nslookup / dig', 'DNS answers'], ['ipconfig / ip addr', 'Address, mask, gateway; 169.254 = no DHCP'], ['arp -a', 'IP-to-MAC; duplicate IP hunting'], ['netstat / ss', 'Listening ports and sessions'], ['nmap -sS -sU -sV -O', 'SYN, UDP, version, OS scans'], ['tcpdump / Wireshark', 'Packet capture (pcap)'], ['LLDP / CDP', 'Which switch port a device is on'], ['TDR / OTDR', 'Distance to a copper / fiber fault']]);
    } },
    mon: { t: 'Syslog / SNMP', h: function () {
      return table(['Level', 'Name', 'Level', 'Name'], [['0', 'Emergency', '4', 'Warning'], ['1', 'Alert', '5', 'Notice'], ['2', 'Critical', '6', 'Informational'], ['3', 'Error', '7', 'Debug']]) +
        '<p>Lower number is worse. <i>Every Awesome Cisco Engineer Will Need Ice-cream Daily.</i></p><h3>SNMP</h3>' +
        ul(['UDP 161: manager polls agents · UDP 162: agents send traps', '<b>Granular trap</b>: one OID and value · <b>verbose trap</b>: the full variable list', '<b>OID</b>: one variable · <b>MIB</b>: the dictionary that translates OIDs', 'Only SNMPv3 adds authentication and encryption']) +
        '<h3>Operations</h3>' + ul(['Visibility: syslog collector feeding a SIEM', 'Anomaly alerting: main downside is false positives', 'Logical diagram = how traffic flows; physical = where things sit', 'Any change to production needs a maintenance window']);
    } },
    cable: { t: 'Cables', h: function () {
      return table(['Cable', 'Use'], [['Straight-through (patch)', 'PC to switch'], ['Crossover', 'Like to like on older gear (auto-MDIX fixes it now)'], ['Rollover (console)', 'Laptop to a router or switch console port'], ['Cat5 / 5e / 6 / 6a', '100 Mbps / 1 Gbps / 1 Gbps (10G to ~55 m) / 10 Gbps at 100 m'], ['STP (shielded)', 'High-EMI areas: motors, welders, power'], ['Multimode fiber, SR (850 nm)', 'Short runs inside buildings'], ['Single-mode fiber, LR (1310 nm)', 'Long runs between buildings or sites']]) +
        '<h3>Common problems</h3>' + ul(['<b>Attenuation</b>: signal weakens past 100 m on copper', '<b>Crosstalk</b>: pairs bleed, often from too much untwisting', '<b>EMI</b>: copper only; never the answer on a fiber question', '<b>Transceiver mismatch</b>: both ends must match (SR with SR, LR with LR)', '<b>Pins 4/5 only</b>: a phone line (POTS); 10/100 uses 1, 2, 3, 6; gigabit uses all 8', '110 block for Cat5e/6 data (66 = old phone) · PDU feeds the rack · front-to-back airflow']);
    } }
  };
  function sheets(el) {
    var cur = ls('np-sheet') || 'ports';
    if (!SHEETS[cur]) cur = 'ports';
    function draw() {
      el.innerHTML = '<div class="tabs">' + Object.keys(SHEETS).map(function (k) { return '<button data-k="' + k + '" class="' + (k === cur ? 'on' : '') + '">' + SHEETS[k].t + '</button>'; }).join('') + '</div><div class="panel cs">' + SHEETS[cur].h() + '</div>';
      el.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { cur = b.dataset.k; ls('np-sheet', cur); draw(); }; });
    }
    draw();
  }

  // ---------- ports: exam + on the job (reference + speed round) ----------
  function ports(el, api) {
    var on = { ex: true, al: true, jb: true }, sec = false, mode = 'list';
    function list() {
      var f = (el.querySelector('#pq') || {}).value || '';
      var fl = f.toLowerCase();
      var rows = P.filter(function (p) { return (sec ? p[5] : on[p[3]]) && (!fl || p.join(' ').toLowerCase().indexOf(fl) >= 0); });
      el.querySelector('#out').innerHTML = rows.length ? table(['Port', 'Proto', 'Service', 'Group', 'Why it matters'], rows.map(function (p) { return [esc(p[0]), esc(p[1]), esc(p[2]), '<span class="grp ' + p[3] + '">' + GN[p[3]] + '</span>' + (p[5] ? ' <span class="grp sp">Sec+</span>' : ''), esc(p[4])]; })) : '<p class="muted">Nothing matches.</p>';
    }
    function draw() {
      el.innerHTML = '<div class="panel cs"><p class="lead"><span class="grp ex">Exam list</span> = the N10-009 objective 1.4 list. <span class="grp al">Also asked</span> = older lists, Sec+ and practice tests. <span class="grp jb">On the job</span> = what tickets and firewall rules ask you for. <span class="grp sp">Sec+</span> = covered in your Sec+ console; the Sec+ list button shows only those (' + P.filter(function (p) { return p[5]; }).length + ').</p>' +
        '<div class="row" style="gap:6px;flex-wrap:wrap;margin-bottom:10px">' + Object.keys(GN).map(function (g) { return '<button class="btn sm' + (!sec && on[g] ? ' pri' : '') + '" data-g="' + g + '">' + GN[g] + '</button>'; }).join('') + '<button class="btn sm' + (sec ? ' pri' : '') + '" data-sec="1">Sec+ list</button>' +
        '<span class="grow"></span><button class="btn sm' + (mode === 'list' ? ' pri' : '') + '" data-m="list">Reference</button><button class="btn sm' + (mode === 'quiz' ? ' pri' : '') + '" data-m="quiz">Speed round</button></div>' +
        (mode === 'list' ? '<input class="in" id="pq" placeholder="Filter: 443, mail, udp, vpn, AD…" autocapitalize="none" autocomplete="off"><div id="out" style="margin-top:10px"></div>' : '<div id="out"></div>') + '</div>';
      el.querySelectorAll('[data-g]').forEach(function (b) { b.onclick = function () { if (sec) { sec = false; } else on[b.dataset.g] = !on[b.dataset.g]; if (!on.ex && !on.al && !on.jb) on.ex = true; draw(); }; });
      el.querySelector('[data-sec]').onclick = function () { sec = !sec; draw(); };
      el.querySelectorAll('[data-m]').forEach(function (b) { b.onclick = function () { mode = b.dataset.m; draw(); }; });
      if (mode === 'list') { el.querySelector('#pq').addEventListener('input', list); list(); } else quiz();
    }
    function quiz() {
      var pool = P.filter(function (p) { return (sec ? p[5] : on[p[3]]) && !/typical/.test(p[0]); }), out = el.querySelector('#out'), left = 60, ok = 0, n = 0, miss = [], timer, cur;
      function norm(x) { return String(x).toLowerCase().replace(/[^0-9a-z]+/g, ' ').trim(); }
      function nums(x) { return (String(x).match(/\d+/g) || []).join(' '); }
      function next() {
        cur = pool[Math.random() * pool.length | 0];
        out.innerHTML = '<div class="row" style="justify-content:space-between"><span class="stat mono">' + ok + '/' + n + ' right</span><span class="timer" id="tl">' + left + 's</span></div>' +
          '<h2 style="margin:10px 0">' + esc(cur[2]) + '</h2><p class="muted small">Type the port number(s). For pairs, type both (e.g. 161 162).</p>' +
          '<form id="pf"><input class="in" id="pa" inputmode="numeric" autocomplete="off" placeholder="port"></form>';
        var f = out.querySelector('#pf'); out.querySelector('#pa').focus();
        f.onsubmit = function (e) {
          e.preventDefault(); var v = nums(out.querySelector('#pa').value), want = nums(cur[0]); n++;
          if (v && v === want) { ok++; api.toast('✓ ' + esc(cur[0]), 900); } else { miss.push(cur); api.toast('✗ ' + esc(cur[2]) + ' = ' + esc(cur[0]), 1800); }
          next();
        };
      }
      function end() {
        clearInterval(timer);
        out.innerHTML = '<h2>' + ok + '/' + n + ' in 60 seconds</h2>' + (miss.length ? '<p class="muted">Missed:</p>' + table(['Port', 'Service'], miss.map(function (p) { return [esc(p[0]), esc(p[2])]; })) : '<p>Clean round.</p>') + '<button class="btn pri" id="again">Go again</button>';
        out.querySelector('#again').onclick = function () { draw(); };
      }
      next();
      timer = setInterval(function () { left--; var t = el.querySelector('#tl'); if (t) t.textContent = left + 's'; if (left <= 0) end(); }, 1000);
      api.setCleanup(function () { clearInterval(timer); });
    }
    draw();
  }

  // ---------- quick decks: flashcards + quiz, weak-card tracking ----------
  function decks(el, api) {
    var hist = ls('np-hist') || {}, mode = ls('np-mode') === 'quiz' ? 'quiz' : 'flash', deck = 'all', q = [], cur = null, shown = false, ok = 0, no = 0, total = 0, opts = [], missed = [];
    function key(c) { return c[0] + '|' + c[1]; }
    function weak() { return D.filter(function (c) { var h = hist[key(c)]; return h && h.n > 0 && h.n >= h.y; }); }
    function pool(d) { return d === 'all' ? D : d === 'weak' ? weak() : D.filter(function (c) { return c[0] === d; }); }
    function start(d) { deck = d; q = shuf(pool(d).slice()); ok = no = 0; total = q.length; missed = []; draw(); next(); }
    function draw() {
      var ks = [['all', 'All']].concat(Object.keys(DN).map(function (k) { return [k, DN[k]]; })).concat([['weak', 'Weak']]);
      el.innerHTML = '<div class="dk"><div class="row" style="gap:6px;margin-bottom:8px"><button class="btn sm' + (mode === 'flash' ? ' pri' : '') + '" data-mo="flash">Flashcards</button><button class="btn sm' + (mode === 'quiz' ? ' pri' : '') + '" data-mo="quiz">Quiz</button><span class="grow"></span><span class="stat" id="st"></span></div>' +
        '<div class="tabs">' + ks.map(function (k) { return '<button data-d="' + k[0] + '" class="' + (k[0] === deck ? 'on' : '') + '">' + k[1] + ' <small>' + pool(k[0]).length + '</small></button>'; }).join('') + '</div>' +
        '<div class="card" id="cd"></div><div class="ctl" id="ctl"' + (mode === 'quiz' ? ' hidden' : '') + '><button class="btn" id="no" disabled>Missed</button><button class="btn" id="fl">Reveal</button><button class="btn pri" id="ok" disabled>Got it</button></div>' +
        '<div class="row" style="margin-top:10px;gap:8px"><button class="btn sm ghost" id="rs">Shuffle and restart</button><button class="btn sm ghost" id="wk">Drill weak cards</button><button class="btn sm ghost" id="cl">Clear history</button></div></div>';
      el.querySelectorAll('[data-d]').forEach(function (b) { b.onclick = function () { start(b.dataset.d); }; });
      el.querySelectorAll('[data-mo]').forEach(function (b) { b.onclick = function () { mode = b.dataset.mo; ls('np-mode', mode); start(deck); }; });
      el.querySelector('#fl').onclick = flip; el.querySelector('#ok').onclick = function () { grade(true); }; el.querySelector('#no').onclick = function () { grade(false); };
      el.querySelector('#rs').onclick = function () { start(deck); }; el.querySelector('#wk').onclick = function () { start('weak'); };
      el.querySelector('#cl').onclick = function () { hist = {}; ls('np-hist', hist); start(deck); };
    }
    function stat() { var s = el.querySelector('#st'); if (s) s.textContent = ok + ' ✓  ' + no + ' ✗  ' + (q.length + (cur ? 1 : 0)) + ' left'; }
    function mark(good) { var h = hist[key(cur)] || (hist[key(cur)] = { y: 0, n: 0 }); if (good) h.y++; else h.n++; ls('np-hist', hist); }
    function next() {
      shown = false; cur = q.shift() || null; var cd = el.querySelector('#cd'); stat();
      var bo = el.querySelector('#ok'), bn = el.querySelector('#no'), bf = el.querySelector('#fl');
      if (bo) { bo.disabled = bn.disabled = true; bf.disabled = !cur; }
      if (!cur) {
        cd.innerHTML = total ? '<h2>' + (mode === 'quiz' ? ok + '/' + total : Math.round(100 * ok / Math.max(1, ok + no)) + '%') + '</h2>' + (missed.length ? '<p class="muted">Missed:</p><ul>' + missed.map(function (c) { return '<li>' + esc(c[1]) + '<br><b style="color:var(--acc)">→ ' + esc(c[2]) + '</b></li>'; }).join('') + '</ul>' : '<p>Clean sweep.</p>') : '<p class="muted">No cards here yet. Weak fills up as you mark cards missed.</p>';
        return;
      }
      if (mode === 'quiz') {
        var same = shuf(D.filter(function (x) { return x[0] === cur[0] && x[2] !== cur[2]; }).map(function (x) { return x[2]; }));
        opts = shuf([cur[2]].concat(same.slice(0, 3)));
        cd.innerHTML = '<span class="tag">' + esc(DN[cur[0]]) + ' · objective ' + cur[3] + '</span><div class="q">' + esc(cur[1]) + '</div><div class="opts">' + opts.map(function (o, i) { return '<button data-i="' + i + '">' + esc(o) + '</button>'; }).join('') + '</div><div id="fb"></div>';
        cd.querySelectorAll('[data-i]').forEach(function (b) { b.onclick = function () { pick(+b.dataset.i); }; });
        return;
      }
      cd.innerHTML = '<span class="tag">' + esc(DN[cur[0]]) + ' · objective ' + cur[3] + '</span><div class="q">' + esc(cur[1]) + '</div><div class="a" id="an" hidden>' + esc(cur[2]) + '</div><p class="muted small" id="hn">Answer out loud, then reveal.</p>';
    }
    function flip() { if (!cur || shown) return; shown = true; el.querySelector('#an').hidden = false; el.querySelector('#hn').textContent = 'Did you have it?'; el.querySelector('#ok').disabled = el.querySelector('#no').disabled = false; el.querySelector('#fl').disabled = true; }
    function grade(good) { if (!cur || !shown) return; mark(good); if (good) ok++; else { no++; missed.push(cur); q.splice(Math.min(q.length, 3 + (Math.random() * 3 | 0)), 0, cur); } next(); }
    function pick(i) {
      if (shown) return; shown = true; var good = opts[i] === cur[2], bs = el.querySelectorAll('#cd [data-i]');
      bs.forEach(function (b, j) { b.disabled = true; if (opts[j] === cur[2]) b.classList.add('r'); });
      mark(good); if (good) ok++; else { no++; missed.push(cur); bs[i].classList.add('w'); }
      stat(); var fb = el.querySelector('#fb'); fb.innerHTML = '<button class="btn pri" id="nx" style="margin-top:6px">Next →</button>'; el.querySelector('#nx').onclick = next;
    }
    function key2(e) {
      if (!el.isConnected) { document.removeEventListener('keydown', key2); return; }
      if (e.target.closest && e.target.closest('input,textarea')) return;
      if (mode === 'quiz') { if (/^[1-4]$/.test(e.key) && !shown) pick(+e.key - 1); else if ((e.key === 'Enter' || e.key === ' ') && shown) { e.preventDefault(); next(); } return; }
      if ((e.key === ' ' || e.key === 'Enter') && !shown) { e.preventDefault(); flip(); } else if (e.key === '1') grade(false); else if (e.key === '2') grade(true);
    }
    document.addEventListener('keydown', key2);
    api.setCleanup(function () { document.removeEventListener('keydown', key2); });
    start('all');
  }

  // ---------- subnetting charts: magic number + seven-second methods (N10-009 1.7) ----------
  function ip2n(x) { var m = String(x || '').trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/); if (!m) return null; var o = m.slice(1).map(Number); if (o.some(function (v) { return v > 255; })) return null; return ((o[0] << 24) >>> 0) + (o[1] << 16) + (o[2] << 8) + o[3]; }
  function n2ip(n) { return [n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.'); }
  function maskN(p) { return p === 0 ? 0 : (0xFFFFFFFF << (32 - p)) >>> 0; }
  var BITV = [128, 64, 32, 16, 8, 4, 2, 1], MV = [128, 192, 224, 240, 248, 252, 254, 255];
  var SUBT = {
    bits: { t: 'Bit values', h: function () {
      return '<p class="lead">Every mask octet is a run of 1s from the left. Add the bit values as you go and you get the only eight numbers a mask octet can be (plus 0).</p>' +
        table(['Bit', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'], [['Value'].concat(BITV), ['Mask octet (running total)'].concat(MV), ['Magic number (256 − mask)'].concat(MV.map(function (v) { return 256 - v; }))]) +
        '<p>Anchor numbers: <b>128 192 224 240 248 252 254 255</b>. Magic numbers run the other way: <b>128 64 32 16 8 4 2 1</b>.</p>';
    } },
    magic: { t: 'Magic number chart', h: function () {
      var rows = [];
      [[2, 9, 16], [3, 17, 24], [4, 25, 30]].forEach(function (g) {
        for (var p = g[1]; p <= g[2]; p++) { var v = MV[(p - 1) % 8]; rows.push(['/' + p, g[0] === 2 ? '2nd' : g[0] === 3 ? '3rd' : '4th', v, 256 - v, n2ip(maskN(p))]); }
      });
      return '<p class="lead">Find the <b>interesting octet</b> (the mask octet that is not 0 or 255). Magic number = 256 − that octet = the block size. /31 and /32 are left off: no usable host range to work out.</p>' +
        table(['CIDR', 'Interesting octet', 'Mask value there', 'Magic number', 'Full mask'], rows);
    } },
    seven: { t: 'Seven-second chart', h: function () {
      var rows = [];
      for (var i = 0; i < 8; i++) {
        var pc = 25 + i, pb = 17 + i, pa = 9 + i;
        rows.push(['/' + pa + ' · /' + pb + ' · /' + pc, MV[i], Math.pow(2, i + 1), 128 / Math.pow(2, i), pc <= 30 ? Math.pow(2, 32 - pc) - 2 : (pc === 31 ? '2 (point-to-point)' : '1 (host route)')]);
      }
      return '<p class="lead">One chart covers every octet: the same eight rows repeat for /9–/16, /17–/24 and /25–/32. <b>Networks</b> starts at 2 and doubles. <b>Addresses</b> starts at 128 and halves. Read the row, skip the math.</p>' +
        table(['CIDR', 'Mask', 'Networks', 'Addresses', 'Hosts (4th octet)'], rows) + '<p class="small muted">CIDR column = the same row for the 2nd, 3rd and 4th octet. Networks = subnets made inside that octet. Addresses = block size (the magic number).</p>' +
        '<h3>Usable hosts by prefix</h3>' + table(['Prefix', 'Mask', 'Addresses', 'Usable hosts'], [16, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30].map(function (p) { var a = Math.pow(2, 32 - p); return ['/' + p, n2ip(maskN(p)), a.toLocaleString(), (a - 2).toLocaleString()]; })) +
        '<p class="lead">Sizing rule: pick the smallest subnet whose usable hosts cover what you need. 40 hosts → /26 (62). 30 hosts → /27 (30, exact fit). 31 hosts → /26.</p>';
    } },
    blocks: { t: 'Block boundaries', h: function () {
      return '<p class="lead">Where each block starts in the interesting octet. Find the start at or below the address\'s value: that is the network. The next start minus 1 is the broadcast.</p>' +
        table(['Block size', 'Block starts'], [128, 64, 32, 16, 8, 4].map(function (b) { var a = []; for (var x = 0; x < 256; x += b) a.push(x); return [b, a.join(' · ')]; }));
    } },
    steps: { t: 'Steps', h: function () {
      return '<h3>Magic number method</h3><ol><li>Write the mask in decimal.</li><li>Find the interesting octet (not 0, not 255).</li><li>Magic number = 256 − the interesting octet.</li><li>Count up in magic numbers until you pass the address\'s value in that octet. The step at or below it is the block start.</li>' +
        '<li><b>Network</b>: copy octets where the mask is 255, block start in the interesting octet, 0 after it.</li><li><b>Broadcast</b>: copy octets where the mask is 255, block start + magic − 1 in the interesting octet, 255 after it.</li><li><b>First host</b> = network + 1. <b>Last host</b> = broadcast − 1.</li></ol>' +
        '<h3>Seven-second rules (chart lookup, no subtraction)</h3>' + table(['Mask octet', 'Network address', 'Broadcast address'], [['255', 'Copy the IP octet', 'Copy the IP octet'], ['Interesting', 'Block start at or below the IP value', 'Next block start − 1'], ['0', '0', '255']]) +
        '<h3>Worked examples (new numbers, same method)</h3>' + table(['Address', 'Mask · magic', 'Network', 'Broadcast', 'First', 'Last'], ['192.168.50.77/26', '10.44.130.9/19', '172.20.201.250/29', '10.97.3.3/12'].map(function (x) { var a = x.split('/'), p = +a[1], ip = ip2n(a[0]), mk = maskN(p), net = (ip & mk) >>> 0, bc = (net | (~mk >>> 0)) >>> 0, mv = MV[(p - 1) % 8]; return [x, n2ip(mk) + ' · ' + (256 - mv), n2ip(net), n2ip(bc), n2ip(net + 1), n2ip(bc - 1)]; }));
    } },
    drill: { t: 'Practice', h: function () { return '<div id="sdr"></div>'; } }
  };
  function subnetDrill(box, api) {
    var cur, streak = 0, tries = 0, right = 0;
    function newQ() {
      var p = 9 + (Math.random() * 22 | 0), ip = ((Math.random() * 223 | 0) + 1) * 16777216 + (Math.random() * 16777216 | 0), mk = maskN(p), net = (ip & mk) >>> 0, bc = (net | (~mk >>> 0)) >>> 0;
      cur = { ip: ip >>> 0, p: p, mk: mk, net: net, bc: bc };
      box.innerHTML = '<p class="muted small" id="sst">Right ' + right + ' / ' + tries + ' · streak ' + streak + '</p><h2 style="margin:6px 0">' + n2ip(cur.ip) + ' /' + p + '</h2>' +
        '<div class="row" style="gap:8px;flex-wrap:wrap">' + [['net', 'Network'], ['bc', 'Broadcast'], ['fi', 'First host'], ['la', 'Last host']].map(function (f) { return '<label style="flex:1 1 200px"><span class="small muted">' + f[1] + '</span><input class="in" data-k="' + f[0] + '" autocomplete="off" inputmode="decimal"></label>'; }).join('') + '</div>' +
        '<div class="row" style="gap:8px;margin-top:10px"><button class="btn pri" id="sck">Check</button><button class="btn ghost" id="sskip">Show answer</button><button class="btn ghost" id="snew">New problem</button></div><div id="sout" style="margin-top:10px"></div>';
      box.querySelector('#sck').onclick = check; box.querySelector('#sskip').onclick = function () { show(true); }; box.querySelector('#snew').onclick = newQ;
      box.querySelector('[data-k=net]').focus();
    }
    function show(gave) {
      var c = cur, io = Math.floor((c.p - 1) / 8), mv = 256 - MV[(c.p - 1) % 8], val = (c.ip >>> (24 - 8 * io)) & 255, start = Math.floor(val / mv) * mv;
      box.querySelector('#sout').innerHTML = (gave ? '' : '') + table(['', 'Answer'], [['Mask', n2ip(c.mk)], ['Interesting octet', ['1st', '2nd', '3rd', '4th'][io] + ' (mask ' + MV[(c.p - 1) % 8] + ')'], ['Magic number', String(mv)], ['Block', start + '–' + (start + mv - 1) + ' (address value ' + val + ')'], ['Network', n2ip(c.net)], ['Broadcast', n2ip(c.bc)], ['First host', n2ip(c.net + 1)], ['Last host', n2ip(c.bc - 1)], ['Usable hosts', (Math.pow(2, 32 - c.p) - 2).toLocaleString()]]);
      if (gave) { tries++; streak = 0; }
      box.querySelector('#sst').textContent = 'Right ' + right + ' / ' + tries + ' · streak ' + streak;
    }
    function check() {
      var want = { net: cur.net, bc: cur.bc, fi: cur.net + 1, la: cur.bc - 1 }, ok = true;
      box.querySelectorAll('[data-k]').forEach(function (i) { var g = ip2n(i.value) === want[i.dataset.k]; i.style.borderColor = g ? 'var(--ok)' : 'var(--bad)'; if (!g) ok = false; });
      tries++; if (ok) { right++; streak++; api.toast('✓ All four right', 1000); } else streak = 0;
      show(false);
    }
    newQ();
  }
  function subnet(el, api) {
    var cur = ls('np-subnet') || 'magic'; if (!SUBT[cur]) cur = 'magic';
    function draw() {
      el.innerHTML = '<div class="tabs">' + Object.keys(SUBT).map(function (k) { return '<button data-k="' + k + '" class="' + (k === cur ? 'on' : '') + '">' + SUBT[k].t + '</button>'; }).join('') + '</div><div class="panel cs">' + SUBT[cur].h() + '</div>';
      el.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { cur = b.dataset.k; ls('np-subnet', cur); draw(); }; });
      if (cur === 'drill') subnetDrill(el.querySelector('#sdr'), api);
    }
    draw();
  }

  // replace the old port table with the bigger one; add sheets and decks near the top
  for (var i = T.length - 1; i >= 0; i--) if (T[i].id === 'porttable') T.splice(i, 1);
  T.unshift({ id: 'decks', title: 'Quick decks: flashcards + quiz', desc: D.length + ' cards in 7 decks (Wi-Fi, ports, routing, troubleshooting, syslog/SNMP, cables, exam-1 misses). Tracks your weak cards.', render: decks });
  T.unshift({ id: 'portsx', title: 'Ports: exam + on the job', desc: P.length + ' ports in three groups, IP protocol numbers, and a 60-second speed round', render: ports });
  T.unshift({ id: 'subnetx', title: 'Subnetting charts (magic number + seven-second)', desc: 'Bit values, the magic number chart, the seven-second chart, block boundaries, the steps, and a graded practice drill', render: subnet });
  T.unshift({ id: 'sheets', title: 'Cheat sheets', desc: 'Wi-Fi, ports, routing, troubleshooting, syslog/SNMP and cables on one page each', render: sheets });

  // every deck card also lands in its objective's Cards tab (spaced repetition)
  var CB = window.N9_CARDS = window.N9_CARDS || {};
  D.forEach(function (c) { (CB[c[3]] = CB[c[3]] || []).push([c[1], c[2]]); });
  window.N9_PORTS = P;
})();
