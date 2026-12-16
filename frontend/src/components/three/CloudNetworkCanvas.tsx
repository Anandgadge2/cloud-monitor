"use client";

import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { cn } from "@/lib/utils";

interface CloudNetworkCanvasProps {
  className?: string;
  intensity?: "hero" | "ambient";
}

interface FlowParticle {
  mesh: THREE.Mesh;
  curve: THREE.QuadraticBezierCurve3;
  progress: number;
  speed: number;
}

export function CloudNetworkCanvas({
  className,
  intensity = "hero",
}: CloudNetworkCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglUnsupported, setWebglUnsupported] = useState(false);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || typeof window === "undefined") return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglUnsupported(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 500;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setClearColor(0x000000, 0);
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 0.6, intensity === "hero" ? 9.5 : 11.5);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
    scene.add(ambientLight);
    const hubLight = new THREE.PointLight(0x38bdf8, 2.2, 20);
    hubLight.position.set(0, 0, 2);
    scene.add(hubLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. MahaIT Core Hub (center)
    const hubGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0x0284c7,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.75,
      roughness: 0.25,
      metalness: 0.6,
    });
    const hubMesh = new THREE.Mesh(hubGeo, hubMat);
    rootGroup.add(hubMesh);
    disposables.push(hubGeo, hubMat);

    const wireGeo = new THREE.IcosahedronGeometry(1.32, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      wireframe: true,
      transparent: true,
      opacity: intensity === "hero" ? 0.35 : 0.2,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    rootGroup.add(wireMesh);
    disposables.push(wireGeo, wireMat);

    // 2. Department Nodes (Left side - Saffron/Amber) & CSP Nodes (Right side - Emerald/Teal)
    const deptPositions = [
      new THREE.Vector3(-4.2, 2.0, -0.6),
      new THREE.Vector3(-4.8, 0.4, 0.7),
      new THREE.Vector3(-4.1, -1.5, -0.3),
      new THREE.Vector3(-2.8, 2.5, 0.4),
      new THREE.Vector3(-2.9, -2.2, 0.5),
    ];

    const cspPositions = [
      new THREE.Vector3(4.2, 2.1, -0.4),
      new THREE.Vector3(4.9, 0.3, 0.6),
      new THREE.Vector3(4.0, -1.6, -0.5),
      new THREE.Vector3(2.8, 2.4, 0.5),
      new THREE.Vector3(2.9, -2.1, 0.4),
    ];

    const nodeGeo = new THREE.SphereGeometry(0.24, 20, 20);
    const ringGeo = new THREE.RingGeometry(0.32, 0.4, 24);
    disposables.push(nodeGeo, ringGeo);

    const deptMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const deptRingMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });

    const cspMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });
    const cspRingMat = new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    disposables.push(deptMat, deptRingMat, cspMat, cspRingMat);

    const flowParticles: FlowParticle[] = [];
    const particleGeo = new THREE.SphereGeometry(0.065, 10, 10);
    const leg1ParticleMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });
    const leg2ParticleMat = new THREE.MeshBasicMaterial({ color: 0x6ee7b7 });
    const lineMatLeg1 = new THREE.LineBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: intensity === "hero" ? 0.32 : 0.18,
    });
    const lineMatLeg2 = new THREE.LineBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: intensity === "hero" ? 0.32 : 0.18,
    });
    disposables.push(
      particleGeo,
      leg1ParticleMat,
      leg2ParticleMat,
      lineMatLeg1,
      lineMatLeg2
    );

    const hubOrigin = new THREE.Vector3(0, 0, 0);

    deptPositions.forEach((pos, idx) => {
      const node = new THREE.Mesh(nodeGeo, deptMat);
      node.position.copy(pos);
      rootGroup.add(node);

      const ring = new THREE.Mesh(ringGeo, deptRingMat);
      ring.position.copy(pos);
      ring.lookAt(camera.position);
      rootGroup.add(ring);

      const mid = pos
        .clone()
        .add(hubOrigin)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, idx % 2 === 0 ? 0.7 : -0.7, 0.5));
      const curve = new THREE.QuadraticBezierCurve3(pos, mid, hubOrigin);
      const pts = curve.getPoints(32);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(lineGeo);
      rootGroup.add(new THREE.Line(lineGeo, lineMatLeg1));

      for (let p = 0; p < 2; p++) {
        const pMesh = new THREE.Mesh(particleGeo, leg1ParticleMat);
        rootGroup.add(pMesh);
        flowParticles.push({
          mesh: pMesh,
          curve,
          progress: (idx * 0.19 + p * 0.5) % 1,
          speed: 0.0042 + idx * 0.0004,
        });
      }
    });

    cspPositions.forEach((pos, idx) => {
      const node = new THREE.Mesh(nodeGeo, cspMat);
      node.position.copy(pos);
      rootGroup.add(node);

      const ring = new THREE.Mesh(ringGeo, cspRingMat);
      ring.position.copy(pos);
      ring.lookAt(camera.position);
      rootGroup.add(ring);

      const mid = hubOrigin
        .clone()
        .add(pos)
        .multiplyScalar(0.5)
        .add(new THREE.Vector3(0, idx % 2 === 0 ? -0.7 : 0.7, 0.5));
      const curve = new THREE.QuadraticBezierCurve3(hubOrigin, mid, pos);
      const pts = curve.getPoints(32);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      disposables.push(lineGeo);
      rootGroup.add(new THREE.Line(lineGeo, lineMatLeg2));

      for (let p = 0; p < 2; p++) {
        const pMesh = new THREE.Mesh(particleGeo, leg2ParticleMat);
        rootGroup.add(pMesh);
        flowParticles.push({
          mesh: pMesh,
          curve,
          progress: (idx * 0.23 + p * 0.5) % 1,
          speed: 0.0045 + idx * 0.00035,
        });
      }
    });

    // 3. Ambient Starfield
    const starCount = intensity === "hero" ? 220 : 120;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 18;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x94a3b8,
      size: 0.045,
      transparent: true,
      opacity: intensity === "hero" ? 0.55 : 0.3,
    });
    const stars = new THREE.Points(starGeo, starMat);
    rootGroup.add(stars);
    disposables.push(starGeo, starMat);

    // Mouse parallax
    const targetPointer = { x: 0, y: 0 };
    const handlePointerMove = (e: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      targetPointer.y = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
    };
    window.addEventListener("mousemove", handlePointerMove, { passive: true });

    // Resize handling
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let rafId = 0;
    const animate = () => {
      if (!prefersReducedMotion) {
        hubMesh.rotation.y += 0.004;
        hubMesh.rotation.x += 0.002;
        wireMesh.rotation.y -= 0.003;
        wireMesh.rotation.z += 0.0015;
        stars.rotation.y += 0.0005;

        flowParticles.forEach((fp) => {
          fp.progress = (fp.progress + fp.speed) % 1;
          fp.curve.getPointAt(fp.progress, fp.mesh.position);
        });

        rootGroup.rotation.y += (targetPointer.x * 0.22 - rootGroup.rotation.y) * 0.04;
        rootGroup.rotation.x += (targetPointer.y * 0.14 - rootGroup.rotation.x) * 0.04;
      } else {
        flowParticles.forEach((fp) => {
          fp.curve.getPointAt(fp.progress, fp.mesh.position);
        });
      }

      renderer.render(scene, camera);
      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(animate);
      }
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("mousemove", handlePointerMove);
      resizeObserver.disconnect();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement && renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [intensity]);

  if (webglUnsupported) {
    return (
      <div
        className={cn(
          "relative overflow-hidden bg-gradient-to-br from-slate-950 via-[#0a2540] to-slate-900",
          className
        )}
      >
        <div className="absolute inset-0 opacity-30 bg-[radial-gradient(circle_at_50%_50%,#38bdf8_0%,transparent_55%)]" />
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className={cn("relative w-full h-full select-none", className)}
    />
  );
}
