const canvas = document.querySelector('#viewer');
const status = document.querySelector('#status');
const reset = document.querySelector('button');
const params = new URLSearchParams(location.search);
const workshopMode = params.has('oficina');
const hudMode = params.has('hud') || workshopMode;
const spriteMode = params.has('sprite') || hudMode;
const directionalMode = params.has('sprite') && params.has('direcional');
if (spriteMode) document.body.classList.add('sprite-mode');

try {
  const [THREE, { OrbitControls }, { GLTFLoader }, { EffectComposer }, { RenderPass }, { UnrealBloomPass }, { OutputPass }] = await Promise.all([
    import('three'),
    import('three/addons/controls/OrbitControls.js'),
    import('three/addons/loaders/GLTFLoader.js'),
    import('three/addons/postprocessing/EffectComposer.js'),
    import('three/addons/postprocessing/RenderPass.js'),
    import('three/addons/postprocessing/UnrealBloomPass.js'),
    import('three/addons/postprocessing/OutputPass.js')
  ]);

  const scene = new THREE.Scene();
  if (!spriteMode) scene.background = new THREE.Color('#251f1b');
  const camera = spriteMode ? new THREE.OrthographicCamera(-.63, .63, .41, -.41, .01, 100) : new THREE.PerspectiveCamera(40, 1, 0.01, 100);
  camera.position.set(...(directionalMode ? [0, 3.8, 4] : spriteMode ? [-2, .35, 0] : [-1.62, .30, .53]));
  camera.lookAt(0, 0, 0);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: spriteMode, preserveDrawingBuffer: spriteMode });
  const pixelRatio = spriteMode ? 1 : Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.13;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.minDistance = 0.7;
  controls.maxDistance = 5;
  controls.saveState();
  reset.addEventListener('click', () => controls.reset());
  const arrowAngles = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] };
  canvas.addEventListener('keydown', event => {
    const angles = arrowAngles[event.key];
    if (!angles) return;
    event.preventDefault();
    const offset = camera.position.clone().sub(controls.target);
    const orbit = new THREE.Spherical().setFromVector3(offset);
    orbit.theta += angles[0];
    orbit.phi = THREE.MathUtils.clamp(orbit.phi + angles[1], .15, Math.PI - .15);
    camera.position.copy(offset.setFromSpherical(orbit).add(controls.target));
    controls.update();
  });

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(), 0.38, 0.34, 0.92));
  composer.addPass(new OutputPass());

  scene.add(new THREE.HemisphereLight('#fff3e5', '#655c63', 1.8));
  const key = new THREE.DirectionalLight('#fff2db', 2.1);
  key.position.set(-2, 3, 3);
  const fill = new THREE.DirectionalLight('#c8d8ff', 0.75);
  fill.position.set(2, 1, -2);
  scene.add(key, fill);

  const model = (await new GLTFLoader().loadAsync('./brasa-fantasma.glb')).scene;
  model.position.sub(new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3()));
  const pivot = new THREE.Group();
  scene.add(pivot);
  pivot.add(model);
  function projectMarkers() {
    scene.updateMatrixWorld(true);
    camera.updateMatrixWorld();
    const grip = model.getObjectByName('Empunhadura');
    const support = model.localToWorld(new THREE.Vector3(0, .325, .20));
    const muzzle = model.getObjectByName('Boca do cano');
    for (const [name, marker] of [['grip', grip?.getWorldPosition(new THREE.Vector3())],
      ['support', support], ['muzzle', muzzle?.getWorldPosition(new THREE.Vector3())]]) {
      if (!marker) continue;
      marker.project(camera);
      canvas.dataset[name + 'X'] = (marker.x + 1) / 2;
      canvas.dataset[name + 'Y'] = (1 - marker.y) / 2;
    }
  }
  if (spriteMode && !directionalMode) projectMarkers();
  const neon = { value: 1 };
  const smokeOrigins = [];
  const alteredMaterials = new Set();

  model.traverse(mesh => {
    if (!mesh.isMesh || !mesh.material.emissiveMap) return;
    const material = mesh.material;
    addWhiteSurfaceOrigins(THREE, mesh, material.emissiveMap.image, smokeOrigins);
    if (alteredMaterials.has(material)) return;
    alteredMaterials.add(material);
    material.emissiveIntensity = 1;
    material.onBeforeCompile = shader => {
      shader.uniforms.brasaPulse = neon;
      shader.uniforms.workshopMagazine = { value: workshopMode };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 brasaLocal;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nbrasaLocal = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float brasaPulse;\nuniform bool workshopMagazine;\nvarying vec3 brasaLocal;')
        .replace('#include <emissivemap_fragment>', [
          '#ifdef USE_EMISSIVEMAP',
          'vec3 paintedGlow = texture2D(emissiveMap, vEmissiveMapUv).rgb;',
          'float orange = smoothstep(0.13, 0.58, (paintedGlow.r - min(paintedGlow.g, paintedGlow.b)) / max(paintedGlow.r, 0.001));',
          'vec3 whiteGlow = paintedGlow * 1.35;',
          'vec3 orangeGlow = vec3(1.0, 0.18, 0.008) * paintedGlow.r * brasaPulse;',
          'totalEmissiveRadiance *= mix(whiteGlow, orangeGlow, orange);',
          '#endif',
          // A região emissiva segue a face do carregador no modelo.
          'if (workshopMagazine) {',
          '  float height = smoothstep(0.018, 0.032, brasaLocal.y) * (1.0 - smoothstep(0.105, 0.128, brasaLocal.y));',
          '  float strip = 1.0 - smoothstep(0.010, 0.021, abs(brasaLocal.z + 0.184));',
          '  float hotCore = 1.0 - smoothstep(0.004, 0.011, abs(brasaLocal.z + 0.184));',
          '  totalEmissiveRadiance += height * strip * mix(vec3(1.0, 0.20, 0.025), vec3(1.0, 0.82, 0.64), hotCore) * (0.52 + 0.38 * brasaPulse);',
          '}'
        ].join('\n'));
    };
  });

  if (!smokeOrigins.length || !alteredMaterials.size) throw new Error('Mapa luminoso indisponível');
  const smoke = createSmoke(THREE, smokeOrigins, workshopMode ? .95 : hudMode ? .58 : .33, workshopMode ? 1.5 : 1, workshopMode);
  if (!spriteMode || hudMode) scene.add(smoke.points);

  let lastAim = null;
  function resize() {
    lastAim = null;
    const width = Math.max(canvas.clientWidth, 1);
    const height = Math.max(canvas.clientHeight, 1);
    camera.aspect = width / height;
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(Math.PI / 9) / Math.min(1, camera.aspect)));
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    composer.setSize(width, height);
    smoke.height.value = height * pixelRatio;
  }

  new ResizeObserver(resize).observe(canvas);
  resize();
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const started = performance.now();
  if (directionalMode) {
    // A mesma inclinação da câmera usada na pose da Ana.
    const pitchScale = 3.8 / Math.hypot(3.8, 4);
    neon.value = 1.92;
    window.renderBrasaFacing = angle => {
      if (lastAim !== null && Math.abs(angle - lastAim) < .005) return canvas;
      lastAim = angle;
      pivot.rotation.y = Math.atan2(Math.cos(angle), Math.sin(angle) / pitchScale);
      projectMarkers();
      renderer.render(scene, camera);
      return canvas;
    };
    window.renderBrasaFacing(Math.PI / 2);
  } else if (workshopMode) {
    const muzzleMarker = model.getObjectByName('Boca_do_cano') ?? model.getObjectByName('Boca do cano');
    const muzzle = muzzleMarker?.getWorldPosition(new THREE.Vector3()) ?? smokeOrigins[0];
    const grip = model.getObjectByName('Empunhadura').getWorldPosition(new THREE.Vector3());
    const glow = new THREE.CanvasTexture(makeWorkshopGlow());
    const emit = (at, color, size) => {
      const material = new THREE.SpriteMaterial({
        map: glow, color, transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, toneMapped: false
      });
      const sprite = new THREE.Sprite(material);
      sprite.position.copy(at);
      sprite.scale.setScalar(size);
      scene.add(sprite);
      return material;
    };
    const white = emit(muzzle.clone().lerp(grip, .10), 0xeefbff, .17);
    const orange = emit(grip.clone().lerp(muzzle, .43).add(new THREE.Vector3(0, .08, 0)), 0xff5513, .29);
    const magazine = emit(model.localToWorld(new THREE.Vector3(0, .075, -.184)), 0xff742b, .11);
    let lastFrame = -1;
    window.renderBrasaWorkshop = () => {
      if (renderer.getContext().isContextLost()) return null;
      const seconds = (performance.now() - started) / 1000;
      const frame = Math.floor(seconds * 30);
      if (lastFrame === frame) return canvas;
      lastFrame = frame;
      const pulse = reduceMotion.matches ? .6 : .6 + .4 * Math.sin(seconds * 2.7);
      neon.value = 2.1 + pulse * 1.4;
      white.opacity = .61;
      orange.opacity = .44 + pulse * .36;
      magazine.opacity = .20 + pulse * .24;
      smoke.update(reduceMotion.matches ? 0 : seconds);
      renderer.render(scene, camera);
      return canvas;
    };
    window.renderBrasaWorkshop();
  } else renderer.setAnimationLoop(now => {
    const seconds = (now - started) / 1000;
    const pulse = reduceMotion.matches ? 1.9 : 1.92 + Math.sin(seconds * Math.PI * 2 / 3.4) * 1.04;
    neon.value = pulse * (hudMode ? 1.25 : 1);
    smoke.update(reduceMotion.matches ? 0 : seconds);
    controls.update();
    if (spriteMode) renderer.render(scene, camera);
    else composer.render();
  });
  canvas.dataset.ready = 'true';
  reset.disabled = false;
  status.textContent = '';
} catch (error) {
  console.error(error);
  status.textContent = 'Não foi possível abrir a prévia com os efeitos 3D.';
}

function addWhiteSurfaceOrigins(THREE, mesh, image, origins) {
  const map = document.createElement('canvas');
  map.width = image.width;
  map.height = image.height;
  const context = map.getContext('2d', { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const { data } = context.getImageData(0, 0, map.width, map.height);
  const { index, attributes } = mesh.geometry;
  const { position, normal, uv } = attributes;
  if (!index || !position || !normal || !uv) return;
  const point = new THREE.Vector3();
  const out = new THREE.Vector3();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);

  for (let i = 0; i < index.count - 2; i += 33) {
    const a = index.getX(i), b = index.getX(i + 1), c = index.getX(i + 2);
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(c)) / 3;
    const v = (uv.getY(a) + uv.getY(b) + uv.getY(c)) / 3;
    const x = Math.floor(THREE.MathUtils.clamp(u, 0, 0.99999) * map.width);
    const y = Math.floor(THREE.MathUtils.clamp(v, 0, 0.99999) * map.height);
    const k = (y * map.width + x) * 4;
    const low = Math.min(data[k], data[k + 1], data[k + 2]);
    const high = Math.max(data[k], data[k + 1], data[k + 2]);
    if (low < 168 || high - low > 50) continue;
    point.set((position.getX(a) + position.getX(b) + position.getX(c)) / 3,
      (position.getY(a) + position.getY(b) + position.getY(c)) / 3,
      (position.getZ(a) + position.getZ(b) + position.getZ(c)) / 3).applyMatrix4(mesh.matrixWorld);
    out.fromBufferAttribute(normal, a).applyNormalMatrix(normalMatrix);
    origins.push(point.clone().addScaledVector(out, 0.012));
  }
}

function makeWorkshopGlow() {
  const image = Object.assign(document.createElement('canvas'), {width: 64, height: 64});
  const context = image.getContext('2d');
  const gradient = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(255,255,255,.88)');
  gradient.addColorStop(.24, 'rgba(255,255,255,.36)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return image;
}

function createSmoke(THREE, origins, opacity, spread, fadeNearWorkshopTop) {
  const count = 42;
  const positions = new Float32Array(count * 3);
  const ages = new Float32Array(count);
  const seeds = new Float32Array(count);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('age', new THREE.BufferAttribute(ages, 1).setUsage(THREE.DynamicDrawUsage));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 1));
  const height = { value: 1 };
  const emission = Array.from({ length: count }, (_, i) => {
    seeds[i] = (i * 0.61803398875) % 1;
    return {
      origin: origins[(i * 29) % origins.length],
      phase: i / count,
      lifetime: 2.0 + seeds[i] * 0.85
    };
  });

  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { viewportHeight: height, smokeOpacity: { value: opacity }, fadeNearWorkshopTop: { value: fadeNearWorkshopTop } },
    vertexShader: [
      'attribute float age; attribute float seed; uniform float viewportHeight;',
      'varying float life; varying float puff;',
      'void main(){',
      '  life=age; puff=seed; vec4 eye=modelViewMatrix*vec4(position,1.0);',
      '  gl_Position=projectionMatrix*eye;',
      '  gl_PointSize=clamp((0.052+0.083*age)*viewportHeight*projectionMatrix[1][1]/(-2.0*eye.z),2.0,180.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform float smokeOpacity; uniform float viewportHeight; uniform bool fadeNearWorkshopTop;',
      'varying float life; varying float puff;',
      'void main(){',
      '  vec2 q=gl_PointCoord*2.0-1.0;',
      '  float turn=puff*6.283+life*1.9;',
      '  vec2 curl=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*q;',
      '  vec2 core=curl*vec2(1.35,0.88);',
      '  vec2 tail=(curl-vec2(0.21,0.22))*vec2(1.28,0.9);',
      '  float density=(0.7*exp(-4.0*dot(core,core))+0.4*exp(-6.0*dot(tail,tail)))',
      '    *(1.0-smoothstep(0.56,1.0,length(q)));',
      '  float fade=smoothstep(0.0,0.16,life)*(1.0-smoothstep(0.28,1.0,life));',
      // Suaviza a fumaça antes do limite superior do painel da Oficina.
      '  if (fadeNearWorkshopTop) {',
      '    float fromTop = 1.0 - gl_FragCoord.y / viewportHeight;',
      '    fade *= smoothstep(0.12, 0.28, fromTop);',
      '  }',
      '  gl_FragColor=vec4(vec3(0.92),density*fade*smokeOpacity);',
      '}'
    ].join('\n')
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return {
    points, height,
    update(seconds) {
      for (let i = 0; i < count; i++) {
        const { origin, phase, lifetime } = emission[i];
        const age = (seconds / lifetime + phase) % 1;
        const wave = seeds[i] * Math.PI * 2 + age * 2.4;
        ages[i] = age;
        positions[i * 3] = origin.x + Math.sin(wave) * age * 0.063;
        positions[i * 3 + 1] = origin.y + age * 0.14 * spread;
        positions[i * 3 + 2] = origin.z + Math.cos(wave) * age * 0.055 * spread;
      }
      geometry.attributes.position.needsUpdate = true;
      geometry.attributes.age.needsUpdate = true;
    }
  };
}




