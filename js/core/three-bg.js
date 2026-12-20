/* 3D background for the menus (Three.js): floating neon keycaps with letters.
   Paused during games so typing stays smooth. Falls back silently if WebGL is not available. */
window.TM = window.TM || {};
(function (TM) {
  'use strict';
  var renderer, scene, camera, caps = [], running = false, raf = 0, mx = 0, my = 0, t0 = 0;
  function capTexture(letter, color) {
    var c = document.createElement('canvas'); c.width = c.height = 128; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, '#263066'); g.addColorStop(1, '#121838'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    x.strokeStyle = color; x.lineWidth = 6; x.strokeRect(6, 6, 116, 116);
    x.fillStyle = '#ffffff'; x.shadowColor = color; x.shadowBlur = 18; x.font = '900 64px Orbitron, Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(letter, 64, 70);
    var tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx;
  }
  TM.Bg3D = {
    init: function (canvas) {
      if (!window.THREE || renderer) return;
      try { renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true }); } catch (e) { canvas.remove(); return; }
      renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100); camera.position.set(0, 0, 14);
      scene.add(new THREE.AmbientLight(0x8899ff, 0.7)); var d = new THREE.DirectionalLight(0xffffff, 1.2); d.position.set(4, 6, 8); scene.add(d);
      var p1 = new THREE.PointLight(0x3fd2ff, 40, 30); p1.position.set(-6, 3, 4); scene.add(p1); var p2 = new THREE.PointLight(0x8b5cf6, 40, 30); p2.position.set(6, -3, 4); scene.add(p2);
      var letters = 'TYPINGMASTERQWERTYASDF'.split(''), colors = ['#3fd2ff', '#8b5cf6', '#f472b6', '#34d399', '#fbbf24'], geo = new THREE.BoxGeometry(1.4, 1.4, 0.55);
      letters.forEach(function (L, i) {
        var col = colors[i % colors.length], side = new THREE.MeshStandardMaterial({ color: 0x1a2150, metalness: 0.4, roughness: 0.35, emissive: new THREE.Color(col), emissiveIntensity: 0.12 });
        var top = new THREE.MeshStandardMaterial({ map: capTexture(L, col), metalness: 0.2, roughness: 0.4 });
        var m = new THREE.Mesh(geo, [side, side, side, side, top, side]);
        m.position.set((Math.random() - 0.5) * 26, (Math.random() - 0.5) * 14, -Math.random() * 10 - 1); m.rotation.set(Math.random() * 0.8, Math.random() * 0.8, Math.random() * 0.4);
        m.userData = { sp: 0.15 + Math.random() * 0.35, ph: Math.random() * 6, rx: (Math.random() - 0.5) * 0.004, ry: (Math.random() - 0.5) * 0.006 };
        scene.add(m); caps.push(m);
      });
      var grid = new THREE.GridHelper(80, 40, 0x3fd2ff, 0x3b2f7a); grid.position.y = -7; grid.material.transparent = true; grid.material.opacity = 0.25; scene.add(grid); this.grid = grid;
      addEventListener('resize', this.resize); addEventListener('pointermove', function (e) { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });
      document.addEventListener('visibilitychange', function () { if (document.hidden) TM.Bg3D.stop(); else if (TM.Bg3D.want) TM.Bg3D.start(); });
      this.resize(); t0 = performance.now();
    },
    resize: function () { if (!renderer) return; renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); },
    frame: function () {
      var t = (performance.now() - t0) / 1000;
      caps.forEach(function (m) { var u = m.userData; m.position.y += Math.sin(t * u.sp + u.ph) * 0.004; m.rotation.x += u.rx; m.rotation.y += u.ry; });
      if (TM.Bg3D.grid) TM.Bg3D.grid.position.z = (t * 1.2) % 2;
      camera.position.x += (mx * 3 - camera.position.x) * 0.03; camera.position.y += (-my * 2 - camera.position.y) * 0.03; camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    },
    start: function () {
      this.want = true; if (!renderer || running || TM.settings().reduceMotion) { if (renderer && TM.settings().reduceMotion) this.frame(); return; }
      running = true; renderer.domElement.style.opacity = 1;
      var loop = function () { if (!running) return; TM.Bg3D.frame(); raf = requestAnimationFrame(loop); }; loop();
    },
    stop: function (hide) { running = false; cancelAnimationFrame(raf); if (hide && renderer) renderer.domElement.style.opacity = 0; },
    pause: function () { this.want = false; this.stop(true); }
  };
})(window.TM);
