// Reads a work from onchfs, the on-chain file system fxhash stored generative works in, straight from the chain.
// fxhash closed on 2026-08-17 and its gateway with it; the files are intact in chain state. Ethereum is read with
// eth_call through public nodes, Tezos through TzKT's public API. Every directory, file and chunk is checked against
// the address it was asked for before it is used, so a node cannot hand back other code under a work's name.
//
// Onchfs.read(chain, root) -> Promise<{ "index.html": { bytes, type }, ... }>   chain: "eth" or "tezos"
(function (global) {
  "use strict";

  // ---- Keccak-256 (the original padding, as Ethereum and onchfs use), on pairs of 32-bit words ----
  var RC = [1, 0, 32898, 0, 32906, 2147483648, 2147516416, 2147483648, 32907, 0, 2147483649, 0, 2147516545, 2147483648,
    32777, 2147483648, 138, 0, 136, 0, 2147516425, 0, 2147483658, 0, 2147516555, 0, 139, 2147483648, 32905, 2147483648,
    32771, 2147483648, 32770, 2147483648, 128, 2147483648, 32778, 0, 2147483658, 2147483648, 2147516545, 2147483648,
    32896, 2147483648, 2147483649, 0, 2147516424, 2147483648];
  var ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
  function permute(s) {
    var C = new Uint32Array(10), B = new Uint32Array(50), x, y, i, lo, hi, n, d;
    for (var round = 0; round < 24; round++) {
      for (x = 0; x < 5; x++) {
        C[2 * x] = s[2 * x] ^ s[2 * x + 10] ^ s[2 * x + 20] ^ s[2 * x + 30] ^ s[2 * x + 40];
        C[2 * x + 1] = s[2 * x + 1] ^ s[2 * x + 11] ^ s[2 * x + 21] ^ s[2 * x + 31] ^ s[2 * x + 41];
      }
      for (x = 0; x < 5; x++) {
        var a = (x + 4) % 5, b = (x + 1) % 5;
        lo = C[2 * a] ^ ((C[2 * b] << 1) | (C[2 * b + 1] >>> 31));
        hi = C[2 * a + 1] ^ ((C[2 * b + 1] << 1) | (C[2 * b] >>> 31));
        for (y = 0; y < 25; y += 5) { s[2 * (x + y)] ^= lo; s[2 * (x + y) + 1] ^= hi; }
      }
      for (i = 0; i < 25; i++) {
        x = i % 5; y = (i / 5) | 0; n = ROT[i]; lo = s[2 * i]; hi = s[2 * i + 1];
        var l2, h2;
        if (n === 0) { l2 = lo; h2 = hi; }
        else if (n < 32) { l2 = (lo << n) | (hi >>> (32 - n)); h2 = (hi << n) | (lo >>> (32 - n)); }
        else if (n === 32) { l2 = hi; h2 = lo; }
        else { n -= 32; l2 = (hi << n) | (lo >>> (32 - n)); h2 = (lo << n) | (hi >>> (32 - n)); }
        d = y + 5 * ((2 * x + 3 * y) % 5);
        B[2 * d] = l2; B[2 * d + 1] = h2;
      }
      for (y = 0; y < 25; y += 5) for (x = 0; x < 5; x++) {
        i = x + y; var j = (x + 1) % 5 + y, k = (x + 2) % 5 + y;
        s[2 * i] = B[2 * i] ^ (~B[2 * j] & B[2 * k]);
        s[2 * i + 1] = B[2 * i + 1] ^ (~B[2 * j + 1] & B[2 * k + 1]);
      }
      s[0] ^= RC[2 * round]; s[1] ^= RC[2 * round + 1];
    }
  }
  function keccak(bytes) {
    var RATE = 136, s = new Uint32Array(50), len = bytes.length, blocks = Math.floor(len / RATE) + 1;
    var q = new Uint8Array(blocks * RATE);
    q.set(bytes); q[len] ^= 0x01; q[q.length - 1] ^= 0x80;
    var dv = new DataView(q.buffer);
    for (var b = 0; b < blocks; b++) {
      for (var i = 0; i < 34; i++) s[i] ^= dv.getUint32(b * RATE + i * 4, true);
      permute(s);
    }
    var out = new Uint8Array(32), od = new DataView(out.buffer);
    for (i = 0; i < 8; i++) od.setUint32(i * 4, s[i], true);
    return out;
  }

  // ---- bytes ----
  function hexToBytes(h) {
    h = h.replace(/^0x/, "");
    var out = new Uint8Array(h.length / 2);
    for (var i = 0; i < out.length; i++) out[i] = parseInt(h.substr(i * 2, 2), 16);
    return out;
  }
  function hex(b) { var s = ""; for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16); return s; }
  function join(parts) {
    var n = 0, i; for (i = 0; i < parts.length; i++) n += parts[i].length;
    var out = new Uint8Array(n), at = 0;
    for (i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
    return out;
  }
  var utf8 = new TextEncoder();
  function same(a, b) { return hex(a) === hex(b).replace(/^0x/, ""); }
  function check(ok, what) { if (!ok) throw new Error("onchfs: " + what + " does not match its address"); }

  // A directory's address: keccak(0x00, then for each entry, names descending: its address, keccak(its name)).
  function dirAddress(names, addrs) {
    var order = names.map(function (n, i) { return i; }).sort(function (a, b) { return names[a] < names[b] ? 1 : names[a] > names[b] ? -1 : 0; });
    var parts = [new Uint8Array([0])];
    order.forEach(function (i) { parts.push(addrs[i], keccak(utf8.encode(names[i]))); });
    return keccak(join(parts));
  }

  // ---- asking the public services: three questions at a time, and again after a pause if one says to slow down ----
  var waiting = [], busy = 0;
  function ask(url, init) {
    return new Promise(function (done, fail) { waiting.push([url, init, done, fail, 0]); next(); });
  }
  function next() {
    while (busy < 3 && waiting.length) {
      var job = waiting.shift();
      busy++;
      (function (job) {
        fetch(job[0], job[1]).then(function (r) {
          if (r.status === 429 || r.status >= 500) throw new Error("onchfs: " + job[0].split("/")[2] + " answered " + r.status);
          return r;
        }).then(function (r) { busy--; job[2](r); next(); }, function (e) {
          busy--;
          if (++job[4] < 5) setTimeout(function () { waiting.unshift(job); next(); }, 400 * Math.pow(2, job[4]));
          else { job[3](e); next(); }
        });
      })(job);
    }
  }

  // ---- Ethereum: the FileSystem contract, read with eth_call ----
  var ETH_FS = "0x9e0f2864c6f125bbf599df6ca6e6c3774c5b2e04";
  var ETH_NODES = ["https://ethereum-rpc.publicnode.com", "https://eth.llamarpc.com", "https://1rpc.io/eth"];
  var SEL_INODES = "7ea664a4", SEL_CHUNKS = "3487ae16";        // inodes(bytes32), concatenateChunks(bytes32[])
  function ethCall(data) {
    var i = 0;
    function attempt() {
      return ask(ETH_NODES[i], {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_call", params: [{ to: ETH_FS, data: "0x" + data }, "latest"] })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j || typeof j.result !== "string") throw new Error("onchfs: no answer from an Ethereum node");
        return hexToBytes(j.result);
      }).catch(function (e) { if (++i < ETH_NODES.length) return attempt(); throw e; });
    }
    return attempt();
  }
  // A small ABI reader for the two answers it needs. Every offset and length is checked against the answer.
  function word(b, at) {
    if (at < 0 || at + 32 > b.length) throw new Error("onchfs: answer too short");
    var n = 0; for (var i = at + 24; i < at + 32; i++) n = n * 256 + b[i];
    for (i = at; i < at + 24; i++) if (b[i]) throw new Error("onchfs: number too large");
    return n;
  }
  function dynBytes(b, at) { var n = word(b, at); if (at + 32 + n > b.length) throw new Error("onchfs: bytes overrun"); return b.slice(at + 32, at + 32 + n); }
  function words32(b, at) {
    var n = word(b, at), out = [];
    if (at + 32 + n * 32 > b.length) throw new Error("onchfs: list overrun");
    for (var i = 0; i < n; i++) out.push(b.slice(at + 32 + i * 32, at + 64 + i * 32));
    return out;
  }
  function strings(b, at) {
    var n = word(b, at), base = at + 32, out = [], dec = new TextDecoder();
    for (var i = 0; i < n; i++) out.push(dec.decode(dynBytes(b, base + word(b, base + i * 32))));
    return out;
  }
  function ethInode(addr) {
    return ethCall(SEL_INODES + hex(addr)).then(function (b) {
      var type = word(b, 0), f = word(b, 32), d = word(b, 64);
      if (type === 0) {                                             // a directory (the contract's InodeType: Directory 0, File 1)
        var names = strings(b, d + word(b, d)), addrs = words32(b, d + word(b, d + 32));
        if (names.length !== addrs.length) throw new Error("onchfs: directory lists do not match");
        check(same(dirAddress(names, addrs), addr), "a directory");
        return { dir: names.map(function (n, i) { return [n, addrs[i]]; }) };
      }
      var meta = dynBytes(b, f + word(b, f)), chunks = words32(b, f + word(b, f + 32));
      // a file's address on Ethereum: keccak(0x01, keccak(its chunks' addresses), keccak(its metadata))
      check(same(keccak(join([new Uint8Array([1]), keccak(join(chunks)), keccak(meta)])), addr), "a file");
      return { chunks: chunks, meta: meta };
    });
  }
  function ethChunk(addr) {
    var data = SEL_CHUNKS + "0".repeat(62) + "20" + "0".repeat(63) + "1" + hex(addr);
    return ethCall(data).then(function (b) {
      var c = dynBytes(b, word(b, 0));
      check(same(keccak(c), addr), "a chunk");
      return c;
    });
  }

  // ---- Tezos: the onchfs contract's big maps, read through TzKT ----
  var TZ_INODES = 549145, TZ_CHUNKS = 549144, TZKT = "https://api.tzkt.io/v1/bigmaps/";
  function tzKey(ptr, addr) {
    return ask(TZKT + ptr + "/keys/" + hex(addr)).then(function (r) {
      if (!r.ok) throw new Error("onchfs: TzKT answered " + r.status);
      return r.json();
    }).then(function (j) { if (!j || !j.value) throw new Error("onchfs: nothing at that address on Tezos"); return j.value; });
  }
  function tzInode(addr) {
    return tzKey(TZ_INODES, addr).then(function (v) {
      if (v.directory) {
        var names = Object.keys(v.directory), addrs = names.map(function (n) { return hexToBytes(v.directory[n]); });
        check(same(dirAddress(names, addrs), addr), "a directory");
        return { dir: names.map(function (n, i) { return [n, addrs[i]]; }) };
      }
      return { chunks: v.file.chunk_pointers.map(hexToBytes), meta: hexToBytes(v.file.metadata), tezos: true };
    });
  }
  function tzChunk(addr) {
    return tzKey(TZ_CHUNKS, addr).then(function (v) {
      var c = hexToBytes(typeof v === "string" ? v : v.bytes || "");
      check(same(keccak(c), addr), "a chunk");
      return c;
    });
  }

  // ---- reading a work ----
  var TYPES = { html: "text/html", js: "text/javascript", mjs: "text/javascript", css: "text/css", json: "application/json",
    png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", glsl: "text/plain", txt: "text/plain" };
  function gunzip(b) {
    if (b[0] !== 0x1f || b[1] !== 0x8b || typeof DecompressionStream === "undefined") return Promise.resolve(b);
    var s = new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"));
    return new Response(s).arrayBuffer().then(function (a) { return new Uint8Array(a); });
  }
  // `step`, if given, is called as the reading goes: with the number of chunks read and checked so far, and the number
  // known of (which grows as each file's list of chunks is read).
  function read(chain, root, step) {
    var inode = chain === "tezos" ? tzInode : ethInode, chunk = chain === "tezos" ? tzChunk : ethChunk;
    var files = {}, count = 0, got = 0, all = 0;
    function one(addr) { return chunk(addr).then(function (c) { got++; if (step) step(got, all); return c; }); }
    function walk(addr, path, depth) {
      if (depth > 8 || ++count > 256) throw new Error("onchfs: the tree is too large");
      return inode(addr).then(function (n) {
        if (n.dir) return Promise.all(n.dir.map(function (e) { return walk(e[1], path + e[0] + "/", depth + 1); }));
        all += n.chunks.length;
        if (step) step(got, all);
        return Promise.all(n.chunks.map(one)).then(function (parts) {
          var content = join(parts);
          // a file's address on Tezos: keccak(0x01, keccak(its content), keccak(its metadata))
          if (n.tezos) check(same(keccak(join([new Uint8Array([1]), keccak(content), keccak(n.meta)])), addr), "a file");
          return gunzip(content).then(function (bytes) {
            var name = path.replace(/\/$/, ""), ext = (name.split(".").pop() || "").toLowerCase();
            files[name] = { bytes: bytes, type: TYPES[ext] || "application/octet-stream" };
          });
        });
      });
    }
    return walk(hexToBytes(root), "", 0).then(function () { return files; });
  }

  // ---- keeping what was read ----
  // A work's files are named by their content, so what was read and checked once cannot change. A copy is kept in the
  // browser's Cache Storage, under the root's address, and a second visit reads it from there in place of the chain.
  // Where there is no Cache Storage, or the copy is not whole, the work is read from the chain again.
  var STORE = "onchfs-v1";
  function base(chain, root) { return "/onchfs-cache/" + chain + "/" + root + "/"; }
  function kept(chain, root) {
    if (typeof caches === "undefined") return Promise.resolve(null);
    return caches.open(STORE).then(function (c) {
      return c.match(base(chain, root)).then(function (r) {
        if (!r) return null;
        return r.json().then(function (index) {
          var files = {};
          return Promise.all(index.map(function (f) {
            return c.match(base(chain, root) + encodeURIComponent(f.name)).then(function (fr) {
              if (!fr) throw new Error("onchfs: a kept file is missing");
              return fr.arrayBuffer().then(function (a) { files[f.name] = { bytes: new Uint8Array(a), type: f.type }; });
            });
          })).then(function () { return files; });
        });
      });
    }).catch(function () { return null; });
  }
  function keep(chain, root, files) {
    if (typeof caches === "undefined") return;
    caches.open(STORE).then(function (c) {
      var names = Object.keys(files);
      return Promise.all(names.map(function (n) {
        return c.put(base(chain, root) + encodeURIComponent(n), new Response(files[n].bytes, { headers: { "Content-Type": files[n].type } }));
      })).then(function () {           // the index last, so a copy without it is never taken as whole
        return c.put(base(chain, root), new Response(JSON.stringify(names.map(function (n) { return { name: n, type: files[n].type }; })), { headers: { "Content-Type": "application/json" } }));
      });
    }).catch(function () {});
  }
  function readKept(chain, root, step) {
    root = String(root).toLowerCase();
    return kept(chain, root).then(function (files) {
      if (files) return files;
      return read(chain, root, step).then(function (fresh) { keep(chain, root, fresh); return fresh; });
    });
  }

  global.Onchfs = { read: readKept, readChain: read, keccak: function (b) { return hex(keccak(b)); } };
})(typeof window !== "undefined" ? window : globalThis);
