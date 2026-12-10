import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ChevronDown, ChevronUp, MapPin, RotateCcw } from 'lucide-react';
import { Language } from '../../types/dss';
import {
  BANGLADESH_ISLAND_POLYGONS,
  BANGLADESH_MAINLAND_COORDS,
  BANGLADESH_RIVER_PATHS,
  BANGLADESH_SERVICE_NODES,
  BangladeshServiceNode,
  MAP_UV_BOUNDS,
  latLonToShapeXY,
  latLonToWorldXZ,
} from '../../data/bangladeshGeoData';

interface BangladeshServiceMap3DProps {
  lang: Language;
}

// Pre-allocated scratch helpers (zero GC inside animation loop)
const _tmpVec3 = new THREE.Vector3();
const _tmpTargetVec = new THREE.Vector3();
const _tmpCamGoal = new THREE.Vector3();
const _tmpScaleVec = new THREE.Vector3();
const _tmpQuat = new THREE.Quaternion();
const _tmpMatrix = new THREE.Matrix4();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function normalizeExtrudeUVs(geometry: THREE.BufferGeometry) {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  if (!pos || !uv) return;
  const spanX = MAP_UV_BOUNDS.maxX - MAP_UV_BOUNDS.minX;
  const spanY = MAP_UV_BOUNDS.maxY - MAP_UV_BOUNDS.minY;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const u = THREE.MathUtils.clamp((vx - MAP_UV_BOUNDS.minX) / spanX, 0, 1);
    const v = THREE.MathUtils.clamp((vy - MAP_UV_BOUNDS.minY) / spanY, 0, 1);
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function createTerrainCanvasTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich emerald-sage topographic base gradient
    const bgGrad = ctx.createLinearGradient(0, 0, size, size);
    bgGrad.addColorStop(0, '#1f7a49');
    bgGrad.addColorStop(0.45, '#16653c');
    bgGrad.addColorStop(1, '#115130');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle elevation glow radial highlights across regional zones
    const zones = [
      { cx: 0.48, cy: 0.48, r: 0.24, color: 'rgba(52, 211, 153, 0.22)' },
      { cx: 0.28, cy: 0.20, r: 0.22, color: 'rgba(110, 231, 183, 0.16)' },
      { cx: 0.78, cy: 0.30, r: 0.22, color: 'rgba(45, 212, 191, 0.16)' },
      { cx: 0.80, cy: 0.68, r: 0.24, color: 'rgba(20, 184, 166, 0.16)' },
      { cx: 0.34, cy: 0.72, r: 0.20, color: 'rgba(74, 222, 128, 0.14)' },
    ];
    for (const z of zones) {
      const grad = ctx.createRadialGradient(
        z.cx * size,
        z.cy * size,
        5,
        z.cx * size,
        z.cy * size,
        z.r * size
      );
      grad.addColorStop(0, z.color);
      grad.addColorStop(1, 'rgba(16, 85, 50, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    }

    // Subtle cartographic graticule grid lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let step = 32; step < size; step += 32) {
      ctx.beginPath();
      ctx.moveTo(step, 0);
      ctx.lineTo(step, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(0, step);
      ctx.lineTo(size, step);
      ctx.stroke();
    }

    // Draw major rivers (Jamuna, Padma, Meghna, Surma, Karnaphuli, Sundarbans delta)
    const spanX = MAP_UV_BOUNDS.maxX - MAP_UV_BOUNDS.minX;
    const spanY = MAP_UV_BOUNDS.maxY - MAP_UV_BOUNDS.minY;

    const toCanvasPt = (lon: number, lat: number) => {
      const { x, y } = latLonToShapeXY(lon, lat);
      const u = (x - MAP_UV_BOUNDS.minX) / spanX;
      const v = (y - MAP_UV_BOUNDS.minY) / spanY;
      return { cx: u * size, cy: (1 - v) * size };
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const river of BANGLADESH_RIVER_PATHS) {
      ctx.beginPath();
      river.forEach(([lon, lat], idx) => {
        const pt = toCanvasPt(lon, lat);
        if (idx === 0) ctx.moveTo(pt.cx, pt.cy);
        else ctx.lineTo(pt.cx, pt.cy);
      });
      ctx.strokeStyle = 'rgba(153, 246, 228, 0.24)';
      ctx.lineWidth = 7;
      ctx.stroke();

      ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(maxAnisotropy, 4));
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      6,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(13, 46, 29, 0.42)');
    grad.addColorStop(0.55, 'rgba(13, 46, 29, 0.16)');
    grad.addColorStop(1, 'rgba(13, 46, 29, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function buildShapeFromLonLat(coords: [number, number][]): THREE.Shape {
  const shape = new THREE.Shape();
  coords.forEach(([lon, lat], idx) => {
    const { x, y } = latLonToShapeXY(lon, lat);
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();
  return shape;
}

// 2D SVG fallback outline string for non-WebGL / context-lost environments
function getFallbackSvgPath(coords: [number, number][]): string {
  return (
    coords
      .map(([lon, lat], idx) => {
        const { x, y } = latLonToShapeXY(lon, lat);
        const px = ((x - MAP_UV_BOUNDS.minX) / (MAP_UV_BOUNDS.maxX - MAP_UV_BOUNDS.minX)) * 320;
        const py = (1 - (y - MAP_UV_BOUNDS.minY) / (MAP_UV_BOUNDS.maxY - MAP_UV_BOUNDS.minY)) * 360;
        return `${idx === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`;
      })
      .join(' ') + ' Z'
  );
}

export function BangladeshServiceMap3D({ lang }: BangladeshServiceMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [selectedNodeId, setSelectedNodeId] = useState<string>('dhaka-hub');
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [webGlUnavailable, setWebGlUnavailable] = useState<boolean>(false);

  const selectedNodeRef = useRef<string>('dhaka-hub');
  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const focusNodeFnRef = useRef<((nodeId: string) => void) | null>(null);

  const activeNode: BangladeshServiceNode =
    BANGLADESH_SERVICE_NODES.find((n) => n.id === selectedNodeId) ||
    BANGLADESH_SERVICE_NODES[0];

  const handleSelectNode = (nodeId: string) => {
    selectedNodeRef.current = nodeId;
    setSelectedNodeId(nodeId);
    focusNodeFnRef.current?.(nodeId);
  };

  const handleResetView = () => {
    selectedNodeRef.current = 'dhaka-hub';
    setSelectedNodeId('dhaka-hub');
    resetCameraFnRef.current?.();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let disposed = false;
    let initRafId = 0;
    let cleanupScene: (() => void) | null = null;

    const initScene = () => {
      if (disposed || !mountRef.current) return () => {};

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      const isSoftwareGl = detectSoftwareWebGL();
      const isLowPowerMobile =
        !isSoftwareGl &&
        typeof window !== 'undefined' &&
        (window.innerWidth < 768 || (navigator.hardwareConcurrency || 4) <= 4);

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl && window.innerWidth >= 640,
          powerPreference: 'high-performance',
        });
      } catch {
        setWebGlUnavailable(true);
        return () => {};
      }

      const canvas = renderer.domElement;
      canvas.style.position = 'absolute';
      canvas.style.inset = '0';
      canvas.style.display = 'block';
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      container.innerHTML = '';
      container.appendChild(canvas);

      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(
        isSoftwareGl || isLowPowerMobile ? 1 : Math.min(window.devicePixelRatio, 1.5)
      );
      renderer.shadowMap.enabled = !isSoftwareGl && window.innerWidth >= 640;
      renderer.shadowMap.type = THREE.PCFShadowMap;

      const initWidth = Math.max(container.clientWidth, 320);
      const initHeight = Math.max(container.clientHeight, 320);
      renderer.setSize(initWidth, initHeight, false);

      // Scene & Studio Environment
      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xeaf5ee);
      scene.fog = new THREE.FogExp2(0xeaf5ee, 0.022);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmremGenerator.dispose();

      // Camera & OrbitControls
      const camera = new THREE.PerspectiveCamera(40, initWidth / initHeight, 0.1, 80);
      const defaultCamPos = new THREE.Vector3(0.45, 7.2, 6.75);
      const defaultTarget = new THREE.Vector3(0, 0.25, 0.15);
      camera.position.copy(defaultCamPos);

      const controls = new OrbitControls(camera, canvas);
      controls.target.copy(defaultTarget);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = false;
      controls.minDistance = 4.5;
      controls.maxDistance = 12.2;
      controls.minPolarAngle = 0.26;
      controls.maxPolarAngle = 1.24;
      controls.autoRotate = false;
      controls.update();

      // Three-point studio lighting rig
      const hemiLight = new THREE.HemisphereLight(0xf4fbf7, 0x244c37, 1.05);
      scene.add(hemiLight);

      const keyLight = new THREE.DirectionalLight(0xfff6e5, 1.85);
      keyLight.position.set(7.2, 11.2, 6.4);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.width = 512;
      keyLight.shadow.mapSize.height = 512;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 32;
      const shadowBound = 6.2;
      keyLight.shadow.camera.left = -shadowBound;
      keyLight.shadow.camera.right = shadowBound;
      keyLight.shadow.camera.top = shadowBound;
      keyLight.shadow.camera.bottom = -shadowBound;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight(0x99f6e4, 0.72);
      rimLight.position.set(-7.5, 5.5, -7.2);
      scene.add(rimLight);

      // Track disposable resources
      const disposables: Array<{ dispose: () => void }> = [envTarget];
      const track = <T extends { dispose: () => void }>(res: T): T => {
        disposables.push(res);
        return res;
      };

      // Root map group for subtle idle motion
      const mapRoot = new THREE.Group();
      scene.add(mapRoot);

      // 1. Contact Shadow Plane (prevents floating appearance)
      const contactTex = track(createContactShadowTexture());
      const contactGeo = track(new THREE.PlaneGeometry(11.4, 11.4));
      const contactMat = track(
        new THREE.MeshBasicMaterial({
          map: contactTex,
          transparent: true,
          depthWrite: false,
          opacity: 0.55,
        })
      );
      const contactMesh = new THREE.Mesh(contactGeo, contactMat);
      contactMesh.rotation.x = -Math.PI / 2;
      contactMesh.position.y = -0.25;
      mapRoot.add(contactMesh);

      // 2. Grounded Architectural Pedestal + Coastal Basin
      const plinthGroup = new THREE.Group();
      const plinthGeo = track(new THREE.CylinderGeometry(4.55, 4.78, 0.24, 40));
      const plinthMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xd9ebe0,
          roughness: 0.74,
          metalness: 0.08,
        })
      );
      const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
      plinthMesh.position.y = -0.12;
      plinthMesh.receiveShadow = !isSoftwareGl;
      plinthGroup.add(plinthMesh);

      const brassTrimGeo = track(new THREE.CylinderGeometry(4.58, 4.58, 0.04, 40, 1, true));
      const brassTrimMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xd4a448,
          roughness: 0.24,
          metalness: 0.86,
          side: THREE.DoubleSide,
        })
      );
      const brassTrim = new THREE.Mesh(brassTrimGeo, brassTrimMat);
      brassTrim.position.y = -0.01;
      plinthGroup.add(brassTrim);

      // Bay of Bengal shallow coastal water plate
      const waterGeo = track(new THREE.CylinderGeometry(4.32, 4.32, 0.03, 40));
      const waterMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xbfe2d8,
          roughness: 0.22,
          metalness: 0.18,
        })
      );
      const waterMesh = new THREE.Mesh(waterGeo, waterMat);
      waterMesh.position.y = 0.015;
      waterMesh.receiveShadow = !isSoftwareGl;
      plinthGroup.add(waterMesh);

      // Subtle compass rings on basin
      const compassMat = track(
        new THREE.MeshBasicMaterial({
          color: 0x16834a,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      for (const r of [2.6, 3.65, 4.18]) {
        const ringGeo = track(new THREE.RingGeometry(r, r + 0.018, 40));
        const ring = new THREE.Mesh(ringGeo, compassMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.035;
        plinthGroup.add(ring);
      }

      mapRoot.add(plinthGroup);

      // 3. Extruded Bangladesh Mainland & Delta Islands
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const terrainTex = track(createTerrainCanvasTexture(maxAniso));
      const terrainTopMat = track(
        new THREE.MeshStandardMaterial({
          map: terrainTex,
          roughness: 0.44,
          metalness: 0.06,
        })
      );
      const terrainSideMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x114f31,
          roughness: 0.62,
          metalness: 0.18,
        })
      );

      const extrudeSettings: THREE.ExtrudeGeometryOptions = {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.045,
        bevelSize: 0.035,
        bevelSegments: 1,
        curveSegments: 4,
      };

      const mainlandShape = buildShapeFromLonLat(BANGLADESH_MAINLAND_COORDS);
      const mainlandGeo = track(new THREE.ExtrudeGeometry(mainlandShape, extrudeSettings));
      normalizeExtrudeUVs(mainlandGeo);
      mainlandGeo.rotateX(-Math.PI / 2);
      mainlandGeo.computeVertexNormals();

      const mainlandMesh = new THREE.Mesh(mainlandGeo, [terrainTopMat, terrainSideMat]);
      mainlandMesh.position.y = 0.03;
      mainlandMesh.castShadow = !isSoftwareGl;
      mainlandMesh.receiveShadow = !isSoftwareGl;
      mapRoot.add(mainlandMesh);

      // Coastal delta islands (Bhola, Hatiya, Sandwip)
      for (const islandCoords of BANGLADESH_ISLAND_POLYGONS) {
        const islandShape = buildShapeFromLonLat(islandCoords);
        const islandGeo = track(
          new THREE.ExtrudeGeometry(islandShape, {
            ...extrudeSettings,
            depth: 0.28,
            bevelSize: 0.02,
            bevelThickness: 0.03,
          })
        );
        normalizeExtrudeUVs(islandGeo);
        islandGeo.rotateX(-Math.PI / 2);
        islandGeo.computeVertexNormals();
        const islandMesh = new THREE.Mesh(islandGeo, [terrainTopMat, terrainSideMat]);
        islandMesh.position.y = 0.03;
        islandMesh.castShadow = !isSoftwareGl;
        islandMesh.receiveShadow = !isSoftwareGl;
        mapRoot.add(islandMesh);
      }

      // Elevated Gold International Perimeter Line
      const borderPoints = BANGLADESH_MAINLAND_COORDS.map(([lon, lat]) => {
        const { x, z } = latLonToWorldXZ(lon, lat);
        return new THREE.Vector3(x, 0.425, z);
      });
      const borderGeo = track(new THREE.BufferGeometry().setFromPoints(borderPoints));
      const borderMat = track(
        new THREE.LineBasicMaterial({
          color: 0xf4c95d,
          transparent: true,
          opacity: 0.9,
        })
      );
      const borderLoop = new THREE.LineLoop(borderGeo, borderMat);
      mapRoot.add(borderLoop);

      // 4. Service Hub Towers, Trajectory Arcs & Instanced Traveling Delivery Pulses
      const surfaceY = 0.415;
      const hubNode = BANGLADESH_SERVICE_NODES[0];
      const hubXZ = latLonToWorldXZ(hubNode.lon, hubNode.lat);
      const hubOrigin = new THREE.Vector3(hubXZ.x, surfaceY + 0.56, hubXZ.z);

      interface AnimatedRoute {
        nodeId: string;
        curve: THREE.QuadraticBezierCurve3;
        packets: Array<{ index: number; offset: number; speed: number }>;
        rippleMesh: THREE.Mesh;
        rippleMat: THREE.MeshBasicMaterial;
        crownMat: THREE.MeshStandardMaterial;
        towerGroup: THREE.Group;
        worldPos: THREE.Vector3;
      }

      const animatedRoutes: AnimatedRoute[] = [];
      const hitTargets: THREE.Mesh[] = [];
      const nodeGroups = new Map<string, { pos: THREE.Vector3; crownMat: THREE.MeshStandardMaterial }>();

      // Shared geometries for regional service towers & packets
      const padGeo = track(new THREE.CylinderGeometry(0.14, 0.17, 0.04, 16));
      const crownGeo = track(new THREE.SphereGeometry(0.085, 14, 10));
      const packetGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
      const rippleGeo = track(new THREE.RingGeometry(0.09, 0.135, 24));
      const hitGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.72, 10));
      const hitMat = track(new THREE.MeshBasicMaterial({ visible: false }));

      const collarBrassMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xd9a441,
          roughness: 0.25,
          metalness: 0.85,
        })
      );
      const pillarMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          roughness: 0.28,
          metalness: 0.18,
        })
      );
      const arcTubeMat = track(
        new THREE.MeshStandardMaterial({
          color: 0x34d399,
          emissive: 0x059669,
          emissiveIntensity: 0.55,
          roughness: 0.3,
          metalness: 0.1,
          transparent: true,
          opacity: 0.72,
        })
      );
      const packetMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfef08a,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.5,
          roughness: 0.15,
          metalness: 0.2,
        })
      );

      const regionalNodes = BANGLADESH_SERVICE_NODES.slice(1);
      const packetInstancedMesh = track(
        new THREE.InstancedMesh(packetGeo, packetMat, regionalNodes.length * 2)
      );
      packetInstancedMesh.frustumCulled = false;
      mapRoot.add(packetInstancedMesh);

      // Build Dhaka Central Coordination Hub (3-part composite spire + orbital ring)
      const hubGroup = new THREE.Group();
      hubGroup.position.set(hubXZ.x, surfaceY, hubXZ.z);

      const hubBaseMesh = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.19, 0.24, 0.08, 24)),
        collarBrassMat
      );
      hubBaseMesh.position.y = 0.04;
      hubGroup.add(hubBaseMesh);

      const spireProfile = [
        new THREE.Vector2(0.0, 0.06),
        new THREE.Vector2(0.11, 0.08),
        new THREE.Vector2(0.075, 0.34),
        new THREE.Vector2(0.055, 0.50),
        new THREE.Vector2(0.0, 0.54),
      ];
      const hubSpireGeo = track(new THREE.LatheGeometry(spireProfile, 18));
      const hubSpireMesh = new THREE.Mesh(
        hubSpireGeo,
        track(
          new THREE.MeshStandardMaterial({
            color: 0x16834a,
            roughness: 0.26,
            metalness: 0.42,
          })
        )
      );
      hubSpireMesh.castShadow = !isSoftwareGl;
      hubGroup.add(hubSpireMesh);

      const hubCrownMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xfde047,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.25,
          roughness: 0.18,
          metalness: 0.35,
        })
      );
      const hubCrownMesh = new THREE.Mesh(
        track(new THREE.SphereGeometry(0.115, 16, 12)),
        hubCrownMat
      );
      hubCrownMesh.position.y = 0.58;
      hubGroup.add(hubCrownMesh);

      const hubOrbitRing = new THREE.Mesh(
        track(new THREE.TorusGeometry(0.24, 0.016, 10, 32)),
        collarBrassMat
      );
      hubOrbitRing.position.y = 0.42;
      hubOrbitRing.rotation.x = Math.PI / 2.6;
      hubGroup.add(hubOrbitRing);

      const hubHitMesh = new THREE.Mesh(hitGeo, hitMat);
      hubHitMesh.position.y = 0.36;
      hubHitMesh.layers.set(1);
      hubHitMesh.userData.nodeId = hubNode.id;
      hubGroup.add(hubHitMesh);
      hitTargets.push(hubHitMesh);

      mapRoot.add(hubGroup);
      nodeGroups.set(hubNode.id, {
        pos: new THREE.Vector3(hubXZ.x, surfaceY + 0.32, hubXZ.z),
        crownMat: hubCrownMat,
      });

      // Build 8 Regional Corner Towers + Service Arcs radiating from Dhaka
      let nextPacketInstanceIdx = 0;
      regionalNodes.forEach((node, idx) => {
        const { x, z } = latLonToWorldXZ(node.lon, node.lat);
        const towerH = 0.24 + node.heightWeight * 0.18;

        const towerGroup = new THREE.Group();
        towerGroup.position.set(x, surfaceY, z);

        const pad = new THREE.Mesh(padGeo, collarBrassMat);
        pad.position.y = 0.02;
        pad.castShadow = !isSoftwareGl;
        towerGroup.add(pad);

        const stemGeo = track(new THREE.CylinderGeometry(0.036, 0.052, towerH, 12));
        const stem = new THREE.Mesh(stemGeo, pillarMat);
        stem.position.y = 0.04 + towerH / 2;
        stem.castShadow = !isSoftwareGl;
        towerGroup.add(stem);

        const crownMat = track(
          new THREE.MeshStandardMaterial({
            color: node.accentHex,
            emissive: node.accentHex,
            emissiveIntensity: 0.9,
            roughness: 0.2,
            metalness: 0.3,
          })
        );
        const crown = new THREE.Mesh(crownGeo, crownMat);
        crown.position.y = 0.06 + towerH;
        towerGroup.add(crown);

        const rippleMat = track(
          new THREE.MeshBasicMaterial({
            color: 0xfbbf24,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        const rippleMesh = new THREE.Mesh(rippleGeo, rippleMat);
        rippleMesh.rotation.x = -Math.PI / 2;
        rippleMesh.position.y = 0.012;
        towerGroup.add(rippleMesh);

        const hitMesh = new THREE.Mesh(hitGeo, hitMat);
        hitMesh.position.y = 0.32;
        hitMesh.layers.set(1);
        hitMesh.userData.nodeId = node.id;
        towerGroup.add(hitMesh);
        hitTargets.push(hitMesh);

        mapRoot.add(towerGroup);

        const destWorld = new THREE.Vector3(x, surfaceY + 0.06 + towerH, z);
        nodeGroups.set(node.id, {
          pos: new THREE.Vector3(x, surfaceY + 0.2, z),
          crownMat,
        });

        // Curved quadratic arc from Dhaka Central Hub -> Regional Corner
        const midX = (hubOrigin.x + destWorld.x) * 0.5;
        const midZ = (hubOrigin.z + destWorld.z) * 0.5;
        const dist = Math.hypot(destWorld.x - hubOrigin.x, destWorld.z - hubOrigin.z);
        const apexY = surfaceY + 0.9 + dist * 0.42;
        const curve = new THREE.QuadraticBezierCurve3(
          hubOrigin.clone(),
          new THREE.Vector3(midX, apexY, midZ),
          destWorld
        );

        const tubeGeo = track(new THREE.TubeGeometry(curve, 24, 0.018, 6, false));
        const tubeMesh = new THREE.Mesh(tubeGeo, arcTubeMat);
        mapRoot.add(tubeMesh);

        const packets = [0, 0.5].map((phase) => ({
          index: nextPacketInstanceIdx++,
          offset: (phase + idx * 0.13) % 1,
          speed: 0.28 + (idx % 3) * 0.04,
        }));

        animatedRoutes.push({
          nodeId: node.id,
          curve,
          packets,
          rippleMesh,
          rippleMat,
          crownMat,
          towerGroup,
          worldPos: new THREE.Vector3(x, surfaceY + 0.2, z),
        });
      });

      // Camera transition state (smoothly damped; cancels on user interaction)
      let isFocusing = false;
      const desiredTarget = defaultTarget.clone();
      const desiredCamPos = defaultCamPos.clone();

      focusNodeFnRef.current = (nodeId: string) => {
        const targetInfo = nodeGroups.get(nodeId);
        if (!targetInfo) return;
        desiredTarget.copy(targetInfo.pos);
        if (nodeId === 'dhaka-hub') {
          desiredCamPos.copy(defaultCamPos);
        } else {
          desiredCamPos.set(
            targetInfo.pos.x * 0.6 + 0.5,
            5.3,
            targetInfo.pos.z * 0.55 + 5.2
          );
        }
        isFocusing = true;
      };

      resetCameraFnRef.current = () => {
        desiredTarget.copy(defaultTarget);
        desiredCamPos.copy(defaultCamPos);
        isFocusing = true;
      };

      const onControlsStart = () => {
        isFocusing = false;
      };
      controls.addEventListener('start', onControlsStart);

      // Raycasting for clicking/hovering 3D regional corners
      const raycaster = new THREE.Raycaster();
      raycaster.layers.set(1);
      const pointerNdc = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };
      let lastHoverCheck = 0;

      const updatePointerNdc = (clientX: number, clientY: number) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
      };

      const onPointerUp = (e: PointerEvent) => {
        const moved = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
        if (moved > 8) return;
        updatePointerNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        if (hits.length > 0) {
          const hitNodeId = hits[0].object.userData?.nodeId as string | undefined;
          if (hitNodeId) {
            selectedNodeRef.current = hitNodeId;
            setSelectedNodeId(hitNodeId);
            focusNodeFnRef.current?.(hitNodeId);
          }
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const now = performance.now();
        if (now - lastHoverCheck < 80) return;
        lastHoverCheck = now;
        updatePointerNdc(e.clientX, e.clientY);
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitTargets, false);
        canvas.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      };

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointerup', onPointerUp);
      canvas.addEventListener('pointermove', onPointerMove);

      // WebGL Context Loss safety
      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebGlUnavailable(true);
      };
      canvas.addEventListener('webglcontextlost', onContextLost);

      // Pre-warm shaders when hardware WebGL is active
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // ResizeObserver scheduled via rAF so canvas resize never re-triggers layout notifications
      let resizeRafId = 0;
      let lastObservedW = initWidth;
      let lastObservedH = initHeight;
      const resizeObserver = new ResizeObserver((entries) => {
        const entry = entries[entries.length - 1];
        if (!entry) return;
        const nextW = Math.max(Math.floor(entry.contentRect.width), 280);
        const nextH = Math.max(Math.floor(entry.contentRect.height), 280);
        if (Math.abs(nextW - lastObservedW) <= 1 && Math.abs(nextH - lastObservedH) <= 1) {
          return;
        }
        cancelAnimationFrame(resizeRafId);
        resizeRafId = requestAnimationFrame(() => {
          if (disposed) return;
          lastObservedW = nextW;
          lastObservedH = nextH;
          camera.aspect = nextW / nextH;
          camera.updateProjectionMatrix();
          renderer.setSize(nextW, nextH, false);
        });
      });
      resizeObserver.observe(container);

      // Paced animation loop with offscreen & tab-visibility pausing
      const clock = new THREE.Clock();
      let frameId = 0;
      let isInView = true;
      let isPageVisible = typeof document === 'undefined' ? true : !document.hidden;
      let isRunning = false;
      let mobileSkipToggle = false;

      function afterDraw(cb: () => void) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed || !isRunning) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      }

      function tick() {
        if (disposed || !isRunning) return;
        if (isLowPowerMobile && !isFocusing) {
          mobileSkipToggle = !mobileSkipToggle;
          if (mobileSkipToggle) {
            frameId = requestAnimationFrame(tick);
            return;
          }
        }
        const delta = Math.min(clock.getDelta(), 0.1);
        const elapsed = clock.getElapsedTime();

        if (!prefersReducedMotion) {
          mapRoot.rotation.y = Math.sin(elapsed * 0.28) * 0.11;
          hubOrbitRing.rotation.z = elapsed * 0.75;
        }

        if (isFocusing) {
          const lerpAlpha = 1 - Math.exp(-4.5 * delta);
          _tmpTargetVec.copy(controls.target).lerp(desiredTarget, lerpAlpha);
          controls.target.copy(_tmpTargetVec);
          _tmpCamGoal.copy(camera.position).lerp(desiredCamPos, lerpAlpha);
          camera.position.copy(_tmpCamGoal);
          if (
            controls.target.distanceToSquared(desiredTarget) < 0.002 &&
            camera.position.distanceToSquared(desiredCamPos) < 0.005
          ) {
            isFocusing = false;
          }
        }

        const activeId = selectedNodeRef.current;
        for (const route of animatedRoutes) {
          const isSelected = activeId === route.nodeId || activeId === 'dhaka-hub';
          route.crownMat.emissiveIntensity =
            activeId === route.nodeId ? 2.1 : isSelected ? 1.05 : 0.45;

          let maxArrivalGlow = 0;
          for (const pkt of route.packets) {
            const progress = prefersReducedMotion
              ? 0.55
              : (elapsed * pkt.speed + pkt.offset) % 1;
            route.curve.getPointAt(progress, _tmpVec3);
            const arcScale = Math.sin(progress * Math.PI) * 0.6 + 0.65;
            const s = isSelected ? arcScale : arcScale * 0.75;
            _tmpScaleVec.set(s, s, s);
            _tmpMatrix.compose(_tmpVec3, _tmpQuat, _tmpScaleVec);
            packetInstancedMesh.setMatrixAt(pkt.index, _tmpMatrix);
            if (progress > 0.82) {
              maxArrivalGlow = Math.max(maxArrivalGlow, (progress - 0.82) / 0.18);
            }
          }

          if (maxArrivalGlow > 0 && !prefersReducedMotion) {
            route.rippleMesh.scale.setScalar(1 + maxArrivalGlow * 2.2);
            route.rippleMat.opacity = (1 - maxArrivalGlow) * 0.75;
          } else {
            route.rippleMesh.scale.setScalar(1);
            route.rippleMat.opacity = 0;
          }
        }
        packetInstancedMesh.instanceMatrix.needsUpdate = true;

        controls.update();
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      }

      const pauseLoop = () => {
        if (!isRunning) return;
        isRunning = false;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
      };

      const resumeLoop = () => {
        if (disposed || isRunning || !isInView || !isPageVisible) return;
        isRunning = true;
        clock.getDelta();
        tick();
      };

      const intersectionObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[entries.length - 1];
          isInView = entry ? entry.isIntersecting : true;
          if (isInView && isPageVisible) {
            resumeLoop();
          } else {
            pauseLoop();
          }
        },
        { rootMargin: '80px', threshold: 0.01 }
      );
      intersectionObserver.observe(container);

      const onVisibilityChange = () => {
        isPageVisible = !document.hidden;
        if (isPageVisible && isInView) {
          resumeLoop();
        } else {
          pauseLoop();
        }
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      resumeLoop();

      return () => {
        pauseLoop();
        cancelAnimationFrame(resizeRafId);
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
        document.removeEventListener('visibilitychange', onVisibilityChange);
        controls.removeEventListener('start', onControlsStart);
        controls.dispose();
        canvas.removeEventListener('pointerdown', onPointerDown);
        canvas.removeEventListener('pointerup', onPointerUp);
        canvas.removeEventListener('pointermove', onPointerMove);
        canvas.removeEventListener('webglcontextlost', onContextLost);
        for (const item of disposables) {
          item.dispose();
        }
        renderer.dispose();
      };
    };

    initRafId = requestAnimationFrame(() => {
      if (!disposed) {
        cleanupScene = initScene();
      }
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(initRafId);
      cleanupScene?.();
    };
  }, []);

  const fallbackSvg = useMemo(() => {
    if (!webGlUnavailable) return null;
    const toSvgXY = (lon: number, lat: number) => {
      const { x, y } = latLonToShapeXY(lon, lat);
      return {
        x: ((x - MAP_UV_BOUNDS.minX) / (MAP_UV_BOUNDS.maxX - MAP_UV_BOUNDS.minX)) * 320,
        y: (1 - (y - MAP_UV_BOUNDS.minY) / (MAP_UV_BOUNDS.maxY - MAP_UV_BOUNDS.minY)) * 360,
      };
    };
    return {
      path: getFallbackSvgPath(BANGLADESH_MAINLAND_COORDS),
      hub: toSvgXY(BANGLADESH_SERVICE_NODES[0].lon, BANGLADESH_SERVICE_NODES[0].lat),
      nodes: BANGLADESH_SERVICE_NODES.slice(1).map((node) => ({
        id: node.id,
        ...toSvgXY(node.lon, node.lat),
      })),
    };
  }, [webGlUnavailable]);

  return (
    <div className="relative h-[400px] sm:h-[440px] lg:h-full lg:min-h-[460px] rounded-2xl overflow-hidden border border-emerald-900/15 bg-[#EAF5EE]">
      {/* Dedicated WebGL Mount Container (never inside HUD overlays) */}
      {!webGlUnavailable ? (
        <div
          ref={mountRef}
          className="absolute inset-0"
          aria-label={
            lang === 'bn'
              ? 'বাংলাদেশের মানচিত্রে দেশব্যাপী থ্রিডি সেবা প্রবাহ'
              : 'Interactive 3D Bangladesh map showing nationwide service delivery'
          }
        />
      ) : (
        <div className="w-full h-full min-h-[380px] lg:min-h-[450px] flex items-center justify-center bg-[#EAF5EE] p-6">
          {fallbackSvg && (
            <svg viewBox="0 0 320 360" className="w-full max-w-[300px] h-auto">
              <path d={fallbackSvg.path} fill="#16653c" stroke="#f4c95d" strokeWidth="2" />
              {fallbackSvg.nodes.map((pt) => (
                <g key={pt.id}>
                  <line
                    x1={fallbackSvg.hub.x}
                    y1={fallbackSvg.hub.y}
                    x2={pt.x}
                    y2={pt.y}
                    stroke="#34d399"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                  <circle cx={pt.x} cy={pt.y} r="5" fill="#fbbf24" />
                </g>
              ))}
              <circle cx={fallbackSvg.hub.x} cy={fallbackSvg.hub.y} r="7" fill="#f59e0b" />
            </svg>
          )}
        </div>
      )}

      {/* Minimal Top-Left Header Bar (static typography, no pulsing dots, solid rgba backing) */}
      <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2">
        <div className="pointer-events-auto bg-white/95 border border-emerald-900/15 rounded-xl px-3.5 py-2 shadow-sm max-w-[82%]">
          <p className="text-[11px] font-semibold text-[#16834A] leading-tight">
            {lang === 'bn'
              ? 'দেশব্যাপী ৩ডি সেবা নেটওয়ার্ক · ৬৪ জেলা'
              : 'Nationwide 3D Service Reach · 64 Districts'}
          </p>
          <p className="text-xs text-[#263B30]/75 mt-0.5 leading-snug">
            {lang === 'bn'
              ? 'মানচিত্র ঘুরিয়ে দেখুন বা যেকোনো অঞ্চলে ক্লিক করুন'
              : 'Drag to orbit or select a regional hub'}
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetView}
          title={lang === 'bn' ? 'ডিফল্ট ভিউতে ফিরুন' : 'Reset 3D View'}
          className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/95 border border-emerald-900/15 text-xs font-semibold text-[#263B30] hover:bg-[#EAF5EE] transition-colors shadow-sm shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#16834A]" />
          <span className="hidden sm:inline whitespace-nowrap">
            {lang === 'bn' ? 'রিসেট' : 'Reset'}
          </span>
        </button>
      </div>

      {/* Collapsible Bottom Dock HUD (solid rgba background, zero backdrop-blur) */}
      <div className="pointer-events-none absolute bottom-3 left-3 right-3 flex flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1 px-3 py-1 rounded-t-lg bg-white/95 border border-b-0 border-emerald-900/15 text-[11px] font-semibold text-[#16834A] hover:bg-[#EAF5EE] transition-colors"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'সেবার অঞ্চল দেখুন' : 'Show Regions'}</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মানচিত্র পুরোটা দেখুন' : 'Collapse Panel'}</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto w-full bg-white/95 border border-emerald-900/15 rounded-xl p-3 shadow-sm space-y-2.5">
            {/* Active Corner Details */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#263B30]">
                  <MapPin className="w-3.5 h-3.5 text-[#16834A] shrink-0" />
                  <span className="truncate">
                    {lang === 'bn' ? activeNode.divisionBn : activeNode.divisionEn}
                  </span>
                </div>
                <p className="text-[11px] text-[#263B30]/75 mt-0.5 line-clamp-2 leading-snug">
                  {lang === 'bn' ? activeNode.programsBn : activeNode.programsEn}
                </p>
              </div>
              <div className="text-[11px] font-semibold text-[#16834A] whitespace-nowrap shrink-0">
                {lang === 'bn' ? activeNode.reachMetricBn : activeNode.reachMetricEn}
              </div>
            </div>

            {/* Interactive Corner / Division Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {BANGLADESH_SERVICE_NODES.map((node) => {
                const selected = node.id === selectedNodeId;
                const shortLabelBn = node.isHub
                  ? 'সদর (ঢাকা)'
                  : node.divisionBn.split(' ')[0].replace(',', '');
                const shortLabelEn = node.isHub
                  ? 'Dhaka Hub'
                  : node.divisionEn.split(' ')[0].replace(',', '');
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => handleSelectNode(node.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      selected
                        ? 'bg-[#16834A] text-white'
                        : 'bg-[#EAF5EE] text-[#263B30] hover:bg-emerald-100'
                    }`}
                  >
                    {lang === 'bn' ? shortLabelBn : shortLabelEn}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
