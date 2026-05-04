import { useState, useEffect, useRef, useCallback } from "react";

// Large container ship side view — Wikimedia Commons (free to use)
const HULL_IMAGE =
  "https://upload.wikimedia.org/wikipedia/commons/thumb/0/05/MSC_Napoli_aground.jpg/1280px-MSC_Napoli_aground.jpg";

const WATERLINE_RATIO = 0.48; // fraction down the image where waterline sits
const MAX_SPEED = 0.44;       // px/frame at full stick (reduced 5×)
const TURN_RATE = 0.64;       // degrees/frame at full stick (reduced 5×)
const ROBOT_W = 52;
const ROBOT_H = 34;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

export default function HullRobotSim() {
  const containerRef = useRef(null);
  const rafRef       = useRef(null);
  const robotPos     = useRef({ x: 140, y: 320 });
  const vel          = useRef({ x: 0, y: 0 });
  const angleRef     = useRef(0);
  const joystick     = useRef({ dx: 0, dy: 0, active: false });
  const robotEl      = useRef(null);
  const keysRef      = useRef({});
  const boundsRef    = useRef({ w: 900, h: 506, wl: 243 });

  // ── Set initial robot Y after first paint ──────────────────────────────
  useEffect(() => {
    const init = () => {
      if (!containerRef.current) return;
      const r = containerRef.current.getBoundingClientRect();
      if (r.width === 0) { requestAnimationFrame(init); return; }
      boundsRef.current = { w: r.width, h: r.height, wl: r.height * WATERLINE_RATIO };
      robotPos.current.y = r.height * WATERLINE_RATIO + 70;
      if (robotEl.current) {
        robotEl.current.style.left = robotPos.current.x + "px";
        robotEl.current.style.top  = robotPos.current.y + "px";
      }
    };
    init();
  }, []);

  // ── Resize ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const ro = new ResizeObserver(() => {
      if (!containerRef.current) return;
      const r = containerRef.current.getBoundingClientRect();
      boundsRef.current = { w: r.width, h: r.height, wl: r.height * WATERLINE_RATIO };
    });
    if (containerRef.current) ro.observe(containerRef.current);
    return () => ro.disconnect();
  }, []);

  // ── Game loop — differential steering ─────────────────────────────────
  // Joystick Y  →  throttle (forward / backward along heading)
  // Joystick X  →  turn rate (rotate heading left / right)
  useEffect(() => {
    function loop() {
      const j = joystick.current;
      const k = keysRef.current;

      let throttle = -j.dy;   // push up = positive throttle
      let turn     =  j.dx;   // push right = turn right

      if (k["ArrowUp"]    || k["w"]) throttle =  1;
      if (k["ArrowDown"]  || k["s"]) throttle = -1;
      if (k["ArrowLeft"]  || k["a"]) turn     = -1;
      if (k["ArrowRight"] || k["d"]) turn     =  1;

      // Rotate heading
      angleRef.current += turn * TURN_RATE;

      // Accelerate forward/back along current heading
      const rad = angleRef.current * Math.PI / 180;
      vel.current.x += Math.cos(rad) * throttle * 0.38;
      vel.current.y += Math.sin(rad) * throttle * 0.38;

      // Friction
      vel.current.x *= 0.82;
      vel.current.y *= 0.82;

      // Clamp speed
      const spd = Math.hypot(vel.current.x, vel.current.y);
      if (spd > MAX_SPEED) {
        vel.current.x = (vel.current.x / spd) * MAX_SPEED;
        vel.current.y = (vel.current.y / spd) * MAX_SPEED;
      }

      robotPos.current.x += vel.current.x;
      robotPos.current.y += vel.current.y;

      const b = boundsRef.current;
      robotPos.current.x = clamp(robotPos.current.x, ROBOT_W / 2, b.w - ROBOT_W / 2);
      robotPos.current.y = clamp(robotPos.current.y, b.wl + 4, b.h - ROBOT_H / 2);

      if (robotEl.current) {
        robotEl.current.style.left      = robotPos.current.x + "px";
        robotEl.current.style.top       = robotPos.current.y + "px";
        robotEl.current.style.transform = `translate(-50%,-50%) rotate(${angleRef.current}deg)`;
      }

      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  // ── Keyboard ───────────────────────────────────────────────────────────
  useEffect(() => {
    const dn = e => { keysRef.current[e.key] = true; };
    const up = e => { keysRef.current[e.key] = false; };
    window.addEventListener("keydown", dn);
    window.addEventListener("keyup",   up);
    return () => { window.removeEventListener("keydown", dn); window.removeEventListener("keyup", up); };
  }, []);

  // ── Joystick ───────────────────────────────────────────────────────────
  const joyBase   = useRef(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const JOY_R = 44;

  const onJoyStart = useCallback((e) => {
    e.preventDefault();
    const t = e.touches ? e.touches[0] : e;
    const rect = joyBase.current.getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    joystick.current.active = true;
    moveJoy(t);
  }, []);

  const onJoyMove = useCallback((e) => {
    e.preventDefault();
    if (!joystick.current.active) return;
    moveJoy(e.touches ? e.touches[0] : e);
  }, []);

  const onJoyEnd = useCallback(() => {
    joystick.current = { dx: 0, dy: 0, active: false };
    setKnob({ x: 0, y: 0 });
  }, []);

  function moveJoy(t) {
    const rx = t.clientX - joyOrigin.current.x;
    const ry = t.clientY - joyOrigin.current.y;
    const mag = Math.hypot(rx, ry);
    const c  = Math.min(mag, JOY_R);
    const nx = mag > 1 ? (rx / mag) * c : rx;
    const ny = mag > 1 ? (ry / mag) * c : ry;
    setKnob({ x: nx, y: ny });
    joystick.current.dx = nx / JOY_R;
    joystick.current.dy = ny / JOY_R;
  }

  return (
    <div style={{
      width: "100%", height: "100vh", background: "#07101a",
      display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      gap: 20, boxSizing: "border-box", padding: 16,
      fontFamily: "'Courier New', monospace",
    }}>

      {/* ── Hull viewport ── */}
      <div
        ref={containerRef}
        style={{
          position: "relative",
          width: "100%", maxWidth: 960,
          aspectRatio: "16/9",
          overflow: "hidden",
          borderRadius: 6,
          boxShadow: "0 0 0 1px #1a3a5c, 0 8px 48px rgba(0,40,120,0.5)",
          background: "#0d1e10",
        }}
      >
        {/* Hull photo — static, JS never touches it */}
        <img
          src={HULL_IMAGE}
          alt="ship hull"
          draggable={false}
          style={{
            position: "absolute", inset: 0,
            width: "100%", height: "100%",
            objectFit: "cover",
            objectPosition: "center 60%",
            userSelect: "none", pointerEvents: "none",
            display: "block",
          }}
        />

        {/* Dark tint on submerged section */}
        <div style={{
          position: "absolute",
          top: `${WATERLINE_RATIO * 100}%`, left: 0, right: 0, bottom: 0,
          background: "rgba(0,10,25,0.3)",
          pointerEvents: "none",
        }} />

        {/* Waterline */}
        <div style={{
          position: "absolute",
          top: `${WATERLINE_RATIO * 100}%`,
          left: 0, right: 0, height: 2,
          background: "rgba(100,180,255,0.55)",
          boxShadow: "0 0 8px rgba(80,160,255,0.7)",
          pointerEvents: "none",
        }} />
        <div style={{
          position: "absolute",
          top: `calc(${WATERLINE_RATIO * 100}% - 18px)`,
          left: 10,
          fontSize: 9, letterSpacing: 3,
          color: "rgba(140,200,255,0.7)",
          pointerEvents: "none",
          fontFamily: "'Courier New', monospace",
        }}>▸ WATERLINE</div>

        {/* Robot */}
        <div
          ref={robotEl}
          style={{
            position: "absolute",
            left: 140, top: 320,
            width: ROBOT_W, height: ROBOT_H,
            transform: "translate(-50%,-50%)",
            pointerEvents: "none",
            willChange: "transform, left, top",
          }}
        >
          <RobotSVG />
        </div>
      </div>

      {/* ── Joystick ── */}
      <div
        ref={joyBase}
        onMouseDown={onJoyStart}
        onMouseMove={onJoyMove}
        onMouseUp={onJoyEnd}
        onMouseLeave={onJoyEnd}
        onTouchStart={onJoyStart}
        onTouchMove={onJoyMove}
        onTouchEnd={onJoyEnd}
        style={{
          width: 120, height: 120, borderRadius: "50%",
          background: "radial-gradient(circle at 40% 35%, #0d2238, #060e1a)",
          border: "1.5px solid #1a3f6a",
          boxShadow: "0 0 24px rgba(0,60,160,0.4), inset 0 1px 0 rgba(100,180,255,0.08)",
          position: "relative", cursor: "grab",
          userSelect: "none", touchAction: "none",
        }}
      >
        {/* Crosshairs */}
        <div style={{ position:"absolute", left:"50%", top:10, bottom:10, width:1, background:"rgba(50,100,180,0.2)", transform:"translateX(-50%)" }}/>
        <div style={{ position:"absolute", top:"50%", left:10, right:10, height:1, background:"rgba(50,100,180,0.2)", transform:"translateY(-50%)" }}/>
        {/* Knob */}
        <div style={{
          position: "absolute",
          width: 40, height: 40, borderRadius: "50%",
          background: "radial-gradient(circle at 38% 32%, #55ccff, #0878b8)",
          border: "1.5px solid rgba(140,220,255,0.6)",
          boxShadow: "0 2px 14px rgba(0,140,255,0.55)",
          top: "50%", left: "50%",
          transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
          pointerEvents: "none",
          willChange: "transform",
          transition: joystick.current.active ? "none" : "transform 0.15s ease-out",
        }} />
      </div>

      <div style={{ fontSize: 9, letterSpacing: 3, color: "#1e3a55" }}>
        ↑/↓ THROTTLE &nbsp;·&nbsp; ←/→ TURN &nbsp;·&nbsp; WASD / ARROWS
      </div>
    </div>
  );
}

function RobotSVG() {
  return (
    <svg width={52} height={34} viewBox="0 0 52 34" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2"  y="2"  width="48" height="8" rx="3.5" fill="#0b1f32" stroke="#08aadd" strokeWidth="1.1"/>
      <rect x="2"  y="24" width="48" height="8" rx="3.5" fill="#0b1f32" stroke="#08aadd" strokeWidth="1.1"/>
      {[8,16,24,32,40].map(x => (
        <g key={x}>
          <rect x={x} y="3"   width="3" height="6" rx="1" fill="rgba(0,180,220,0.25)"/>
          <rect x={x} y="25"  width="3" height="6" rx="1" fill="rgba(0,180,220,0.25)"/>
        </g>
      ))}
      <rect x="8" y="8" width="36" height="18" rx="4" fill="#0a1d2e" stroke="#1a8fbf" strokeWidth="1.2"/>
      <rect x="6"  y="15" width="40" height="4" rx="2" fill="rgba(0,200,255,0.18)" stroke="rgba(0,200,255,0.4)" strokeWidth="0.8"/>
      <polygon points="44,17 52,13 52,21" fill="#1a8fbf"/>
      <circle cx="26" cy="17" r="5"   fill="#071422" stroke="#0af" strokeWidth="1"/>
      <circle cx="26" cy="17" r="2.2" fill="#0af"/>
      <circle cx="26" cy="17" r="5"   fill="none" stroke="rgba(0,170,255,0.2)" strokeWidth="3.5"/>
      <circle cx="14" cy="17" r="2" fill="#00ff88" opacity="0.9"/>
    </svg>
  );
}
