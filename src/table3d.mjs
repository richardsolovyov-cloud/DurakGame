import {
  AmbientLight, BoxGeometry, CanvasTexture, Color, DirectionalLight, Group,
  Mesh, MeshBasicMaterial, MeshStandardMaterial, OrthographicCamera, PlaneGeometry,
  RepeatWrapping, Scene, SRGBColorSpace, TorusGeometry, WebGLRenderer
} from 'three';
import { BOT, SUITS, rankOf, rankText, suitOf } from './engine.mjs';

const width = .91, length = 1.28;

function painted(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  draw(ctx, w, h);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return map;
}

function facePaint(id) {
  return painted(256, 360, (g, w, h) => {
    const paper = g.createLinearGradient(0, 0, w, h);
    paper.addColorStop(0, '#fff8e9');
    paper.addColorStop(1, '#e8d9ba');
    g.fillStyle = paper;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#b9aa89';
    g.lineWidth = 2;
    g.strokeRect(12, 12, w - 24, h - 24);
    const suit = suitOf(id), symbol = SUITS[suit][0], rank = rankText(rankOf(id));
    g.fillStyle = suit === 'H' || suit === 'D' ? '#923d38' : '#20362c';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = '110px Georgia, serif';
    g.fillText(symbol, w / 2, h / 2 + 5);
    for (let i = 0; i < 2; i++) {
      g.save();
      if (i) { g.translate(w, h); g.rotate(Math.PI); }
      g.font = 'bold 42px Georgia, serif';
      g.fillText(rank, 45, 50);
      g.font = '34px Georgia, serif';
      g.fillText(symbol, 45, 86);
      g.restore();
    }
  });
}

function backPaint() {
  return painted(192, 270, (g, w, h) => {
    g.fillStyle = '#cfb986';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#214037';
    g.fillRect(8, 8, w - 16, h - 16);
    g.strokeStyle = '#c9ae74';
    g.strokeRect(14, 14, w - 28, h - 28);
    for (let y = 30; y < h - 22; y += 14) for (let x = 28; x < w - 19; x += 14) {
      g.beginPath(); g.moveTo(x, y - 4); g.lineTo(x + 4, y); g.lineTo(x, y + 4); g.lineTo(x - 4, y); g.closePath(); g.stroke();
    }
    g.fillStyle = '#214037';
    g.beginPath(); g.arc(w / 2, h / 2, 33, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.fillStyle = '#dfc58e';
    g.font = '38px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('♠', w / 2, h / 2 + 1);
  });
}

export function createTable(container, onFailure) {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: false, antialias: true });
  if (!context) throw new Error('WebGL2 unavailable');
  const renderer = new WebGLRenderer({ canvas, context, antialias: true });
  container.append(canvas);
  let observer, disposed = false, aspect = 1, halfHeight = 4, last;
  const geometries = new Set(), materials = new Set(), maps = new Set();
  const geometry = item => (geometries.add(item), item);
  const material = item => (materials.add(item), item);
  const map = item => (maps.add(item), item);

  function dispose() {
    if (disposed) return;
    disposed = true;
    observer?.disconnect();
    canvas.removeEventListener('webglcontextlost', fail);
    for (const resource of [...geometries, ...materials, ...maps]) resource.dispose();
    renderer.dispose();
    canvas.remove();
  }
  function fail(event) {
    event?.preventDefault();
    dispose();
    onFailure();
  }

  try {
    const scene = new Scene();
    scene.background = new Color('#17251e');
    const camera = new OrthographicCamera(-1, 1, 1, -1, .1, 60);
    camera.position.set(0, 9.4, 8.3);
    camera.lookAt(0, 0, 0);
    scene.add(new AmbientLight(0xffebce, 2.0));
    const key = new DirectionalLight(0xffeed9, 2.1);
    key.position.set(-4, 8, -3);
    scene.add(key);

    const felt = map(painted(512, 512, (g, w, h) => {
      const image = g.createImageData(w, h);
      let seed = 42;
      for (let i = 0; i < image.data.length; i += 4) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const n = (seed >>> 28) - 7;
        image.data[i] = 27 + n; image.data[i + 1] = 75 + n; image.data[i + 2] = 58 + n; image.data[i + 3] = 255;
      }
      g.putImageData(image, 0, 0);
    }));
    felt.wrapS = felt.wrapT = RepeatWrapping;
    felt.repeat.set(10, 5);
    const surface = new Mesh(geometry(new PlaneGeometry(38, 17)), material(new MeshStandardMaterial({ map: felt, roughness: 1 })));
    surface.rotation.x = -Math.PI / 2;
    scene.add(surface);
    const railing = material(new MeshStandardMaterial({ color: '#50372a', roughness: .8 }));
    const trim = material(new MeshStandardMaterial({ color: '#a18457', roughness: .8 }));
    const rails = [-1, 1].map(() => {
      const frame = new Mesh(geometry(new BoxGeometry(38, .20, .33)), railing);
      const line = new Mesh(geometry(new BoxGeometry(38, .025, .04)), trim);
      scene.add(frame, line);
      return { frame, line };
    });
    const etch = material(new MeshBasicMaterial({ color: '#a8bb8d', transparent: true, opacity: .20 }));
    const rings = [1.32, 1.48].map(radius => {
      const ring = new Mesh(geometry(new TorusGeometry(radius, .009, 5, 80)), etch);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = .012;
      scene.add(ring);
      return ring;
    });
    const crest = new Mesh(geometry(new PlaneGeometry(2.4, 2.4)), material(new MeshBasicMaterial({
      map: map(painted(256, 256, (g, w, h) => {
        g.font = '133px Georgia, serif'; g.fillStyle = '#b6cba1'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('♠', w / 2, h / 2);
      })), transparent: true, opacity: .11, depthWrite: false
    })));
    crest.rotation.x = -Math.PI / 2;
    crest.position.y = .016;
    scene.add(crest);

    const body = geometry(new BoxGeometry(width, .04, length));
    const face = geometry(new PlaneGeometry(width - .012, length - .012));
    const edge = material(new MeshStandardMaterial({ color: '#c4b391', roughness: .8 }));
    const back = material(new MeshBasicMaterial({ map: map(backPaint()) }));
    const shadow = material(new MeshBasicMaterial({ color: '#04110c', transparent: true, opacity: .27, depthWrite: false }));
    const shadowGeometry = geometry(new PlaneGeometry(width + .05, length + .05));
    const faces = new Map(), pool = [];
    function faceFor(id) {
      if (!id) return back;
      if (!faces.has(id)) faces.set(id, material(new MeshBasicMaterial({ map: map(facePaint(id)) })));
      return faces.get(id);
    }
    function tile() {
      const group = new Group();
      const box = new Mesh(body, edge);
      const top = new Mesh(face, back);
      const shade = new Mesh(shadowGeometry, shadow);
      top.rotation.x = shade.rotation.x = -Math.PI / 2;
      top.position.y = .022;
      group.add(box, top, shade);
      scene.add(group);
      return { group, top, shade };
    }
    function draw(view) {
      if (disposed || !view || !container.clientWidth || !container.clientHeight) return;
      let used = 0;
      const place = (id, x, y, z, angle = 0, scale = 1, shade = true) => {
        const t = pool[used] ?? (pool[used] = tile());
        used++;
        t.group.visible = true;
        t.group.position.set(x, y, z);
        t.group.rotation.y = angle;
        t.group.scale.setScalar(scale);
        t.top.material = faceFor(id);
        t.shade.visible = shade;
        t.shade.position.set(.045, (.023 - y) / scale, .045);
      };
      const narrow = aspect < 1.65;
      const side = Math.min(halfHeight * aspect * .7, 5.3);
      const stockZ = narrow ? 2.45 : .48;
      if (view.stockCount) {
        place(view.faceUp, -side + .54, .055, stockZ + .13, -Math.PI / 2, .92);
        const height = Math.min(5, view.stockCount - 1);
        for (let i = 0; i < height; i++) place(null, -side, .12 + i * .041, stockZ, .065, .92, i === 0);
      }
      for (let i = 0; i < Math.min(3, view.discardCount); i++) place(null, side - i * .04, .052 + i * .042, stockZ + i * .045, -.23 + i * .1, .87, i === 0);
      const visible = Math.min(13, view.handCounts[BOT]);
      for (let i = 0; i < visible; i++) {
        const offset = i - (visible - 1) / 2;
        place(null, offset * Math.min(.38, 2.75 / Math.max(visible, 1)), .07 + i * .014, -2.72 + Math.abs(offset) * .03, -offset * .09, .77, i === 0);
      }
      const cols = narrow ? 3 : 6;
      const spacing = narrow ? 1.13 : 1.22;
      const twoRows = view.table.length > cols;
      view.table.forEach(({ attack, cover }, i) => {
        const row = Math.floor(i / cols), col = i % cols;
        const total = Math.min(cols, view.table.length - row * cols);
        const x = (col - (total - 1) / 2) * spacing - .08;
        const z = twoRows ? -.94 + row * 1.50 : -.33;
        place(attack, x, .065, z, .045, narrow ? .85 : 1);
        if (cover) place(cover, x + .24, .12, z + .37, -.09, narrow ? .85 : 1);
      });
      for (let i = used; i < pool.length; i++) pool[i].group.visible = false;
      for (const ring of rings) ring.visible = !view.table.length;
      crest.visible = !view.table.length;
      renderer.render(scene, camera);
    }

    function resize() {
      if (disposed || !container.clientWidth || !container.clientHeight) return;
      const w = container.clientWidth, h = container.clientHeight;
      aspect = w / h;
      halfHeight = Math.max(3.55, 2.38 / aspect);
      camera.left = -halfHeight * aspect; camera.right = -camera.left;
      camera.top = halfHeight; camera.bottom = -halfHeight;
      camera.updateProjectionMatrix();
      for (const [i, sign] of [-1, 1].entries()) {
        const { frame, line } = rails[i];
        const z = halfHeight / .75 - .17;
        frame.position.set(0, .04, sign * z);
        line.position.set(0, .13, sign * (z - .17));
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      if (last) draw(last);
    }
    canvas.addEventListener('webglcontextlost', fail);
    observer = new ResizeObserver(() => { try { resize(); } catch { fail(); } });
    observer.observe(container);
    resize();
    return { render(view) { last = view; try { draw(view); } catch { fail(); } }, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
