import { useEffect, useRef } from "react";

/**
 * 旧 Django 登录页 `user_login.html` 的背景画布（标注扫描 / 点云建筑）。
 */
export const LoginVisualCanvas = () => {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;

    let animationFrameId;
    let w = 0;
    let h = 0;
    const mouse = { x: 0, y: 0 };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.6);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * ratio);
      canvas.height = Math.floor(h * ratio);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      mouse.x = mouse.x || w / 2;
      mouse.y = mouse.y || h / 2;
    };

    const handleMouseMove = (event) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
    };

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", handleMouseMove);

    const spherePoints = [];
    const numSpherePoints = 900;
    for (let i = 0; i < numSpherePoints; i += 1) {
      const phi = Math.acos(-1 + (2 * i) / numSpherePoints);
      const theta = Math.sqrt(numSpherePoints * Math.PI) * phi;
      spherePoints.push({
        x: Math.cos(theta) * Math.sin(phi),
        y: Math.sin(theta) * Math.sin(phi),
        z: Math.cos(phi),
      });
    }

    const cityBlocks = Array.from({ length: 46 }, () => ({
      hFront: Math.random() * 120 + 34,
      hBack: Math.random() * 190 + 86,
    }));

    const buildings = Array.from({ length: 8 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.38,
      vy: (Math.random() - 0.5) * 0.34,
      sizeX: Math.random() * 30 + 16,
      sizeY: Math.random() * 48 + 26,
      sizeZ: Math.random() * 28 + 16,
      rotX: Math.random() * Math.PI,
      rotY: Math.random() * Math.PI,
      vRotX: (Math.random() - 0.5) * 0.014,
      vRotY: (Math.random() - 0.5) * 0.014,
      prob: (Math.random() * 0.15 + 0.84).toFixed(3),
      pointCloud: Array.from({ length: 72 }, () => ({
        px: (Math.random() - 0.5) * 2,
        py: (Math.random() - 0.5) * 2,
        pz: (Math.random() - 0.5) * 2,
      })),
    }));

    const particles = Array.from({ length: 56 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      vx: (Math.random() - 0.5) * 0.3,
      vy: (Math.random() - 0.5) * 0.3,
      size: Math.random() * 2 + 1.3,
    }));

    const baseVerts = [
      [-1, -1, -1],
      [1, -1, -1],
      [1, 1, -1],
      [-1, 1, -1],
      [-1, -1, 1],
      [1, -1, 1],
      [1, 1, 1],
      [-1, 1, 1],
    ];
    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 4],
      [0, 4],
      [1, 5],
      [2, 6],
      [3, 7],
    ];

    let rotationX = 0;
    let rotationY = 0;

    const drawLoop = () => {
      ctx.fillStyle = "#0a0f1c";
      ctx.fillRect(0, 0, w, h);

      const scanWidth = w + 1500;
      const scanX = ((Date.now() * 0.3) % scanWidth) - 500;
      const blockWidth = w / 44;

      ctx.lineWidth = 1;
      cityBlocks.forEach((block, index) => {
        const bx = index * blockWidth - blockWidth;
        const isLabeled = bx < scanX;
        const inScan = Math.abs(bx - scanX) < 120;

        ctx.fillStyle = isLabeled ? "rgba(30,58,138,0.15)" : "rgba(15,23,42,0.5)";
        ctx.strokeStyle = inScan
          ? "rgba(147,197,253,0.32)"
          : isLabeled
            ? "rgba(59,130,246,0.16)"
            : "rgba(51,65,85,0.2)";
        ctx.strokeRect(bx, h - block.hBack, blockWidth, block.hBack);
        ctx.fillRect(bx, h - block.hBack, blockWidth, block.hBack);

        ctx.fillStyle = isLabeled ? "rgba(30,58,138,0.3)" : "rgba(15,23,42,0.8)";
        ctx.strokeStyle = inScan
          ? "rgba(147,197,253,0.62)"
          : isLabeled
            ? "rgba(59,130,246,0.4)"
            : "rgba(51,65,85,0.38)";
        ctx.strokeRect(bx + blockWidth * 0.15, h - block.hFront, blockWidth * 0.7, block.hFront);
        ctx.fillRect(bx + blockWidth * 0.15, h - block.hFront, blockWidth * 0.7, block.hFront);
      });

      ctx.fillStyle = "rgba(96,165,250,0.04)";
      ctx.fillRect(scanX - 250, 0, 250, h);
      ctx.fillStyle = "rgba(147,197,253,0.9)";
      ctx.shadowColor = "rgba(147,197,253,1)";
      ctx.shadowBlur = 15;
      ctx.fillRect(scanX, 0, 2, h);
      ctx.shadowBlur = 0;

      rotationY += 0.0015;
      rotationX += 0.0008;
      const cx = w / 2;
      const cy = h / 2;
      const radius = Math.min(w, h) * 0.3;
      const projectedPoints = [];

      ctx.save();
      ctx.translate(cx, cy);
      spherePoints.forEach((point) => {
        const x1 = point.x * Math.cos(rotationY) - point.z * Math.sin(rotationY);
        const z1 = point.x * Math.sin(rotationY) + point.z * Math.cos(rotationY);
        const y1 = point.y * Math.cos(rotationX) - z1 * Math.sin(rotationX);
        const z2 = point.y * Math.sin(rotationX) + z1 * Math.cos(rotationX);
        const scale = 1 / (z2 + 2.2);
        const px = x1 * scale * radius;
        const py = y1 * scale * radius;
        projectedPoints.push({ px, py, z: z2 });

        if (z2 > -0.6) {
          const alpha = Math.max(0.1, (z2 + 1) / 2) * 0.6;
          ctx.fillStyle = `rgba(59,130,246,${alpha})`;
          ctx.beginPath();
          ctx.arc(px, py, Math.max(0.5, (z2 + 1.5) * 1.5 * scale), 0, Math.PI * 2);
          ctx.fill();
        }
      });

      ctx.lineWidth = 0.5;
      for (let i = 0; i < projectedPoints.length; i += 5) {
        for (let j = i + 1; j < projectedPoints.length; j += 5) {
          const p1 = projectedPoints[i];
          const p2 = projectedPoints[j];
          if (p1.z > 0 && p2.z > 0) {
            const dx = p1.px - p2.px;
            const dy = p1.py - p2.py;
            const distSq = dx * dx + dy * dy;
            if (distSq < radius * 0.28 * (radius * 0.28)) {
              const dist = Math.sqrt(distSq);
              const alpha = Math.max(0, 1 - dist / (radius * 0.28)) * 0.25;
              ctx.strokeStyle = `rgba(147,197,253,${alpha * ((p1.z + 1) * 0.5)})`;
              ctx.beginPath();
              ctx.moveTo(p1.px, p1.py);
              ctx.lineTo(p2.px, p2.py);
              ctx.stroke();
            }
          }
        }
      }
      ctx.restore();

      buildings.forEach((building) => {
        building.x += building.vx;
        building.y += building.vy;
        building.rotX += building.vRotX;
        building.rotY += building.vRotY;

        if (building.x < -200) building.x = w + 200;
        if (building.x > w + 200) building.x = -200;
        if (building.y < -200) building.y = h + 200;
        if (building.y > h + 200) building.y = -200;

        const isLabeled = building.x < scanX;
        const inScan = Math.abs(building.x - scanX) < 100;
        const distToScan = scanX - building.x;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;

        const project = (px, py, pz) => {
          const x1 = px * building.sizeX;
          const y1 = py * building.sizeY;
          const z1 = pz * building.sizeZ;
          const x2 = x1 * Math.cos(building.rotY) - z1 * Math.sin(building.rotY);
          const z2 = x1 * Math.sin(building.rotY) + z1 * Math.cos(building.rotY);
          const y2 = y1 * Math.cos(building.rotX) - z2 * Math.sin(building.rotX);
          const screenX = building.x + x2;
          const screenY = building.y + y2;
          minX = Math.min(minX, screenX);
          maxX = Math.max(maxX, screenX);
          minY = Math.min(minY, screenY);
          maxY = Math.max(maxY, screenY);
          return [screenX, screenY];
        };

        const projVerts = baseVerts.map((vert) => project(vert[0], vert[1], vert[2]));
        if (!isLabeled && !inScan) {
          ctx.fillStyle = "rgba(100,116,139,0.5)";
          building.pointCloud.forEach((point) => {
            const [sx, sy] = project(point.px, point.py, point.pz);
            ctx.beginPath();
            ctx.arc(sx, sy, 1.4, 0, Math.PI * 2);
            ctx.fill();
          });
        } else {
          ctx.strokeStyle = inScan ? "rgba(147,197,253,0.9)" : "rgba(59,130,246,0.4)";
          ctx.lineWidth = inScan ? 2.5 : 1.5;
          ctx.beginPath();
          edges.forEach((edge) => {
            const p1 = projVerts[edge[0]];
            const p2 = projVerts[edge[1]];
            ctx.moveTo(p1[0], p1[1]);
            ctx.lineTo(p2[0], p2[1]);
          });
          ctx.stroke();

          ctx.fillStyle = inScan ? "rgba(219,234,254,0.9)" : "rgba(96,165,250,0.5)";
          building.pointCloud.forEach((point) => {
            const [sx, sy] = project(point.px, point.py, point.pz);
            ctx.fillRect(sx, sy, 2, 2);
          });

          if (isLabeled && distToScan > 40) {
            const dropoff = Math.max(0.15, 1 - distToScan / (w * 0.7));
            const bw = maxX - minX;
            const bh = maxY - minY;
            ctx.strokeStyle = `rgba(96,165,250,${dropoff * 0.9})`;
            ctx.lineWidth = 1.5;
            ctx.strokeRect(minX - 8, minY - 8, bw + 16, bh + 16);
            ctx.fillStyle = `rgba(30,58,138,${dropoff * 0.95})`;
            const textStr = `BUILDING [Confidence: ${building.prob}]`;
            ctx.font = "bold 10px Inter, system-ui, sans-serif";
            const tw = ctx.measureText(textStr).width;
            ctx.fillRect(minX - 8, minY - 26, tw + 12, 18);
            ctx.fillStyle = `rgba(255,255,255,${dropoff})`;
            ctx.fillText(textStr, minX - 2, minY - 14);
          }
        }
      });

      particles.forEach((particle, index) => {
        particle.x += particle.vx;
        particle.y += particle.vy;
        if (particle.x < 0) particle.x = w;
        if (particle.x > w) particle.x = 0;
        if (particle.y < 0) particle.y = h;
        if (particle.y > h) particle.y = 0;

        const dxm = mouse.x - particle.x;
        const dym = mouse.y - particle.y;
        const distToMouse = Math.sqrt(dxm * dxm + dym * dym);
        if (distToMouse > 1 && distToMouse < 200) {
          const force = (200 - distToMouse) / 200;
          particle.vx += (dxm / distToMouse) * force * 0.08;
          particle.vy += (dym / distToMouse) * force * 0.08;
          ctx.strokeStyle = `rgba(96,165,250,${force * 0.4})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(particle.x, particle.y);
          ctx.lineTo(mouse.x, mouse.y);
          ctx.stroke();
        }

        particle.vx *= 0.97;
        particle.vy *= 0.97;
        ctx.fillStyle = "rgba(59,130,246,0.4)";
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
        ctx.fill();

        for (let j = index + 1; j < particles.length; j += 1) {
          const nextParticle = particles[j];
          const dx = particle.x - nextParticle.x;
          const dy = particle.y - nextParticle.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < 22500) {
            const dist = Math.sqrt(distSq);
            ctx.strokeStyle = `rgba(96,165,250,${(1 - dist / 150) * 0.2})`;
            ctx.lineWidth = 0.5;
            ctx.beginPath();
            ctx.moveTo(particle.x, particle.y);
            ctx.lineTo(nextParticle.x, nextParticle.y);
            ctx.stroke();
          }
        }
      });

      animationFrameId = requestAnimationFrame(drawLoop);
    };

    drawLoop();

    return () => {
      cancelAnimationFrame(animationFrameId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  return <canvas ref={canvasRef} id="login-visual-canvas" className="login-background__canvas" />;
};
