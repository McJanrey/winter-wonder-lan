/* Homepage night sky (dark navy, purple aurora, snowfall) for every other page.
   Same colours and motion as index.html. Pages that had their own winter scene get it hidden. */
(function () {
  var css = document.createElement("style");
  css.textContent =
    "#sky{position:fixed;inset:0;pointer-events:none;z-index:-1;overflow:hidden;background:#001e3c}" +
    "#skyAurora{position:absolute;left:0;top:0;width:100%;height:62%;filter:blur(12px) saturate(1.3);opacity:0;animation:skyAuIn 3s .4s ease forwards}" +
    "@keyframes skyAuIn{to{opacity:.75}}" +
    "#skySnow{position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1}" +
    "@supports (height:100lvh){#sky,#skySnow{bottom:auto;height:100lvh}}" +
    "#scene,#snow{display:none!important}" +
    "html{background:#001e3c!important}body{background:transparent!important}";
  document.head.appendChild(css);

  var sky = document.createElement("div"); sky.id = "sky"; sky.setAttribute("aria-hidden", "true");
  var au = document.createElement("canvas"); au.id = "skyAurora"; sky.appendChild(au);
  var sn = document.createElement("canvas"); sn.id = "skySnow"; sn.setAttribute("aria-hidden", "true");
  document.body.insertBefore(sn, document.body.firstChild);
  document.body.insertBefore(sky, sn);

  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function vh() { return sky.clientHeight || innerHeight; }
  // phone address bars resize the page on scroll; only rebuild when the width really changes
  function onWidth(f) { var w = innerWidth; addEventListener("resize", function () { if (innerWidth !== w) { w = innerWidth; f(); } }); }

  // aurora
  var actx = au.getContext("2d"), AW, AH;
  function sizeA() {
    AW = Math.max(220, Math.round(innerWidth / 3)); AH = Math.max(130, Math.round(vh() * 0.62 / 3));
    au.width = AW; au.height = AH;
  }
  sizeA(); onWidth(sizeA);
  var bands = [
    { c: "87,165,252", y: .26, amp: .10, h: .55, sp: .12, f: 1.3, a: .42 },
    { c: "152,198,255", y: .22, amp: .12, h: .50, sp: .10, f: 1.1, a: .30 },
    { c: "116,219,131", y: .34, amp: .08, h: .40, sp: .16, f: 2.0, a: .22 },
    { c: "116,219,131", y: .32, amp: .07, h: .35, sp: .14, f: 1.6, a: .12 }
  ];
  function drawAurora(t) {
    actx.globalCompositeOperation = "source-over"; actx.clearRect(0, 0, AW, AH);
    actx.globalCompositeOperation = "lighter";
    var step = Math.max(3, AW / 90);
    bands.forEach(function (b) {
      var tops = [], bots = [];
      for (var x = -step; x <= AW + step; x += step) {
        var u = x / AW;
        var wave = Math.sin(u * 6.2832 * b.f + t * b.sp * 3) * .5 + Math.sin(u * 6.2832 * b.f * 2.3 - t * b.sp * 2 + b.y * 9) * .25;
        var top = AH * (b.y + wave * b.amp);
        var len = AH * b.h * (.62 + .38 * Math.sin(u * 7 + t * .35 + b.f * 2));
        tops.push([x, top]); bots.push([x, top + len]);
      }
      var g = actx.createLinearGradient(0, AH * (b.y - b.amp * .8), 0, AH * (b.y + b.amp * .8 + b.h));
      var br = .82 + .18 * Math.sin(t * .4 + b.f * 3);
      g.addColorStop(0, "rgba(" + b.c + ",0)");
      g.addColorStop(.35, "rgba(" + b.c + "," + b.a * .30 * br + ")");
      g.addColorStop(.78, "rgba(" + b.c + "," + b.a * .85 * br + ")");
      g.addColorStop(1, "rgba(" + b.c + ",0)");
      actx.fillStyle = g; actx.beginPath(); actx.moveTo(tops[0][0], tops[0][1]);
      for (var i = 1; i < tops.length - 1; i++) actx.quadraticCurveTo(tops[i][0], tops[i][1], (tops[i][0] + tops[i + 1][0]) / 2, (tops[i][1] + tops[i + 1][1]) / 2);
      actx.lineTo(bots[bots.length - 1][0], bots[bots.length - 1][1]);
      for (var j = bots.length - 2; j > 0; j--) actx.quadraticCurveTo(bots[j][0], bots[j][1], (bots[j][0] + bots[j - 1][0]) / 2, (bots[j][1] + bots[j - 1][1]) / 2);
      actx.closePath(); actx.fill();
    });
  }
  // let the load stinger have the whole frame budget; start the sky once it has gone
  function whenClear(f) {
    var t0 = Date.now();
    (function wait() { if (!document.getElementById("stinger") || Date.now() - t0 > 6000) f(); else setTimeout(wait, 150); })();
  }
  function frameA(now) { drawAurora(now / 1000); if (!reduce) requestAnimationFrame(frameA); }
  drawAurora(0);
  whenClear(function () { requestAnimationFrame(frameA); });

  // snowfall
  if (reduce) return;
  var ctx = sn.getContext("2d"), W, H, flakes = [];
  function make(any) { var z = Math.random(); return { x: Math.random() * W, y: any ? Math.random() * H : -10, z: z, r: 1 + z * z * 3.2, v: 24 + z * 60, s: Math.random() * 6.28 }; }
  function sizeS() {
    var d = Math.min(window.devicePixelRatio || 1, 2); W = innerWidth; H = vh();
    sn.width = W * d; sn.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0);
    var n = Math.round(Math.min(150, Math.max(50, W * H / 12000)));
    while (flakes.length < n) flakes.push(make(true));
    flakes.length = n;
  }
  sizeS(); onWidth(sizeS);
  // one pre-drawn soft flake, scaled per flake (a radial gradient per flake per frame is slow on phones)
  var dot = document.createElement("canvas"); dot.width = dot.height = 32;
  var dc = dot.getContext("2d"), dg = dc.createRadialGradient(16, 16, 0, 16, 16, 16);
  dg.addColorStop(0, "rgba(255,255,255,1)"); dg.addColorStop(1, "rgba(255,255,255,0)");
  dc.fillStyle = dg; dc.fillRect(0, 0, 32, 32);
  var last = performance.now();
  function tick(now) {
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    ctx.clearRect(0, 0, W, H);
    flakes.forEach(function (f) {
      f.y += f.v * dt; f.x += Math.sin(now / 1500 + f.s) * 14 * dt + 6 * dt;
      if (f.y > H + 10) { var n = make(false); f.x = n.x; f.y = n.y; }
      if (f.x > W + 10) f.x = -10;
      var d = f.r * 3.2;
      ctx.globalAlpha = .55 + f.z * .4; ctx.drawImage(dot, f.x - d / 2, f.y - d / 2, d, d);
    });
    ctx.globalAlpha = 1;
    requestAnimationFrame(tick);
  }
  whenClear(function () { last = performance.now(); requestAnimationFrame(tick); });
})();
