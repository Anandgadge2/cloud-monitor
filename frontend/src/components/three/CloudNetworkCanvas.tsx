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
    camera.position.set(0, 0.5, intensity === "hero" ? 9.5 : 11.5);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Crisp Daylight Lighting
    const ambientLight = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambientLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.1);
    dirLight.position.set(4, 6, 8);
    scene.add(dirLight);
    const hubLight = new THREE.PointLight(0x1d4ed8, 1.8, 18);
    hubLight.position.set(0, 0, 2.5);
    scene.add(hubLight);

    const disposables: Array<{ dispose: () => void }> = [];

    // 1. MahaIT Core Hub (Cobalt / Indigo)
    const hubGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const hubMat = new THREE.MeshStandardMaterial({
      color: 0x1d4ed8,
      emissive: 0x4f46e5,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.45,
    });
    const hubMesh = new THREE.Mesh(hubGeo, hubMat);
    rootGroup.add(hubMesh);
    disposables.push(hubGeo, hubMat);

    const wireGeo = new THREE.IcosahedronGeometry(1.34, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: 0x4f46e5,
      wireframe: true,
      transparent: true,
      opacity: intensity === "hero" ? 0.34 : 0.2,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    rootGroup.add(wireMesh);
    disposables.push(wireGeo, wireMat);

    // 2. Department Nodes (Left - Saffron/Amber #d97706) & CSP Nodes (Right - Emerald #059669)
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
    const ringGeo = new THREE.RingGeometry(0.32, 0.41, 24);
    disposables.push(nodeGeo, ringGeo);

    const deptMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.2,
    });
    const deptRingMat = new THREE.MeshBasicMaterial({
      color: 0xd97706,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });

    const cspMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      emissive: 0x10b981,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.2,
    });
    const cspRingMat = new THREE.MeshBasicMaterial({
      color: 0x059669,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
    });
    disposables.push(deptMat, deptRingMat, cspMat, cspRingMat);

    const flowParticles: FlowParticle[] = [];
    const particleGeo = new THREE.SphereGeometry(0.07, 10, 10);
    const leg1ParticleMat = new THREE.MeshBasicMaterial({ color: 0xd97706 });
    const leg2ParticleMat = new THREE.MeshBasicMaterial({ color: 0x059669 });
    const lineMatLeg1 = new THREE.LineBasicMaterial({
      color: 0xd97706,
      transparent: true,
      opacity: intensity === "hero" ? 0.38 : 0.22,
    });
    const lineMatLeg2 = new THREE.LineBasicMaterial({
      color: 0x059669,
      transparent: true,
      opacity: intensity === "hero" ? 0.38 : 0.22,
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

    // 3. Subtle Ambient Grid Particles (Light Cobalt / Slate)
    const starCount = intensity === "hero" ? 180 : 100;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      starPositions[i * 3] = (Math.random() - 0.5) * 18;
      starPositions[i * 3 + 1] = (Math.random() - 0.5) * 10;
      starPositions[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: 0x64748b,
      size: 0.045,
      transparent: true,
      opacity: intensity === "hero" ? 0.35 : 0.2,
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
          "relative overflow-hidden bg-gradient-to-br from-slate-50 via-sky-50 to-indigo-50",
          className
        )}
      >
        <div className="absolute inset-0 opacity-40 bg-[radial-gradient(circle_at_50%_50%,#3b82f6_0%,transparent_55%)]" />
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
