/**
 * Crisp 2D Canvas avionics HUD: Airspeed tape, Altitude tape, Heading compass,
 * Artificial Horizon pitch ladder, Fuel/Hull/Throttle/Flaps/Gear, and Mini-Radar.
 */
export class HudRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { w, h };
  }

  render(physics, missionMgr, cameraMode, mouseStickActive, mouseNorm) {
    const { w, h } = this.resize();
    const ctx = this.ctx;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const hudGreen = '#3ef5a3';
    const hudCyan = '#58d5ff';
    const hudWarn = '#ff5252';
    const hudAmber = '#ffb03b';

    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 18, 0.85)';
    ctx.shadowBlur = 4;

    // 1. Artificial Horizon & Pitch Ladder (Center)
    this._drawPitchLadder(ctx, cx, cy, physics, hudGreen);

    // 2. Top Heading Compass Tape
    this._drawHeadingTape(ctx, cx, 58, physics.heading, physics.position, missionMgr.getActiveWaypoint(), hudGreen, hudAmber);

    // 3. Left Airspeed Tape
    this._drawSpeedTape(ctx, Math.max(82, cx - 230), cy, physics.knots, hudGreen, hudCyan);

    // 4. Right Altitude & VSI Tape
    this._drawAltitudeTape(ctx, Math.min(w - 82, cx + 230), cy, physics.altitude, physics.agl, physics.vsi, hudGreen, hudCyan);

    // 5. Bottom-Left Systems Panel (Throttle, Fuel, Hull, Flaps, Gear, Score)
    this._drawSystemsPanel(ctx, 20, h - 148, physics, missionMgr, cameraMode, hudGreen, hudCyan, hudAmber, hudWarn);

    // 6. Bottom-Right Mini-Radar
    this._drawMiniRadar(ctx, w - 92, h - 92, 66, physics, missionMgr.getActiveWaypoint(), hudGreen, hudAmber);

    // 7. Mouse-stick reticle if enabled
    if (mouseStickActive) {
      ctx.strokeStyle = 'rgba(88, 213, 255, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 48, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = hudAmber;
      ctx.beginPath();
      ctx.arc(cx + mouseNorm.x * 48, cy + mouseNorm.y * 48, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // 8. Center Warnings
    this._drawWarnings(ctx, cx, cy - 115, physics, hudWarn, hudAmber);

    ctx.restore();
  }

  _drawPitchLadder(ctx, cx, cy, physics, color) {
    ctx.save();
    ctx.translate(cx, cy);

    // Fixed aircraft boresight (- v -)
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(-10, 0);
    ctx.lineTo(0, 8);
    ctx.lineTo(10, 0);
    ctx.lineTo(26, 0);
    ctx.stroke();

    // Rotating & pitching horizon + rungs
    ctx.rotate((-physics.roll * Math.PI) / 180);
    const pxPerDeg = 4.2;
    const pitchPx = physics.pitch * pxPerDeg;

    ctx.beginPath();
    ctx.rect(-135, -125, 270, 250);
    ctx.clip();

    // Horizon line (0 deg)
    ctx.strokeStyle = 'rgba(62, 245, 163, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-110, pitchPx);
    ctx.lineTo(-28, pitchPx);
    ctx.moveTo(28, pitchPx);
    ctx.lineTo(110, pitchPx);
    ctx.stroke();

    // Pitch rungs every 10 deg
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = color;
    for (let deg = -30; deg <= 30; deg += 10) {
      if (deg === 0) continue;
      const y = pitchPx - deg * pxPerDeg;
      ctx.setLineDash(deg < 0 ? [5, 4] : []);
      ctx.beginPath();
      ctx.moveTo(-58, y);
      ctx.lineTo(-22, y);
      ctx.moveTo(22, y);
      ctx.lineTo(58, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.textAlign = 'right';
      ctx.fillText(String(deg), -62, y + 4);
      ctx.textAlign = 'left';
      ctx.fillText(String(deg), 62, y + 4);
    }

    ctx.restore();

    // AoA & G readout under boresight
    ctx.fillStyle = 'rgba(200, 240, 255, 0.85)';
    ctx.font = '11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`AOA ${physics.aoa.toFixed(1)}°   ${physics.gForce.toFixed(1)}G`, cx, cy + 142);
  }

  _drawHeadingTape(ctx, cx, y, heading, pos, wp, color, wpColor) {
    const tapeW = 280;
    ctx.fillStyle = 'rgba(6, 16, 24, 0.56)';
    ctx.fillRect(cx - tapeW / 2, y - 14, tapeW, 34);
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.45)';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - tapeW / 2, y - 14, tapeW, 34);

    ctx.save();
    ctx.beginPath();
    ctx.rect(cx - tapeW / 2, y - 14, tapeW, 34);
    ctx.clip();

    const pxPerDeg = 3.2;
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'center';
    const labels = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

    for (let d = -50; d <= 50; d += 5) {
      const deg = Math.round((heading + d) / 5) * 5;
      const diff = deg - heading;
      const x = cx + diff * pxPerDeg;
      const normDeg = ((deg % 360) + 360) % 360;
      const isMajor = normDeg % 15 === 0;

      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x, y + 18);
      ctx.lineTo(x, y + (isMajor ? 9 : 13));
      ctx.stroke();

      if (isMajor) {
        ctx.fillStyle = color;
        const txt = labels[normDeg] ?? String(normDeg).padStart(3, '0');
        ctx.fillText(txt, x, y + 5);
      }
    }

    // Waypoint bearing bug
    if (wp) {
      const dx = wp.pos.x - pos.x;
      const dz = wp.pos.z - pos.z;
      const wpBearing = (((Math.atan2(dx, -dz) * 180) / Math.PI) + 360) % 360;
      let diff = wpBearing - heading;
      if (diff > 180) diff -= 360;
      if (diff < -180) diff += 360;
      const bx = Math.max(cx - tapeW / 2 + 8, Math.min(cx + tapeW / 2 - 8, cx + diff * pxPerDeg));
      ctx.fillStyle = wpColor;
      ctx.fillText('▼', bx, y - 3);
    }

    ctx.restore();

    // Center HDG box
    ctx.fillStyle = 'rgba(6, 16, 24, 0.9)';
    ctx.fillRect(cx - 32, y + 22, 64, 22);
    ctx.strokeStyle = color;
    ctx.strokeRect(cx - 32, y + 22, 64, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`HDG ${String(Math.round(heading)).padStart(3, '0')}`, cx, y + 37);
  }

  _drawSpeedTape(ctx, x, cy, knots, color, cyan) {
    const boxW = 66;
    const boxH = 190;
    ctx.fillStyle = 'rgba(6, 16, 24, 0.56)';
    ctx.fillRect(x - boxW / 2, cy - boxH / 2, boxW, boxH);
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.45)';
    ctx.strokeRect(x - boxW / 2, cy - boxH / 2, boxW, boxH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - boxW / 2, cy - boxH / 2, boxW, boxH);
    ctx.clip();

    const pxPerKt = 2.1;
    ctx.font = '11px monospace';
    ctx.textAlign = 'right';
    const base = Math.floor(knots / 10) * 10;
    for (let k = base - 50; k <= base + 50; k += 10) {
      if (k < 0) continue;
      const y = cy - (k - knots) * pxPerKt;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x + boxW / 2 - 10, y);
      ctx.lineTo(x + boxW / 2, y);
      ctx.stroke();
      if (k % 20 === 0) {
        ctx.fillStyle = color;
        ctx.fillText(String(k), x + boxW / 2 - 14, y + 4);
      }
    }
    ctx.restore();

    // Digital readout box
    ctx.fillStyle = 'rgba(6, 16, 24, 0.92)';
    ctx.fillRect(x - boxW / 2 - 4, cy - 13, boxW + 8, 26);
    ctx.strokeStyle = color;
    ctx.strokeRect(x - boxW / 2 - 4, cy - 13, boxW + 8, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(knots)} KT`, x, cy + 5);

    ctx.fillStyle = cyan;
    ctx.font = 'bold 10px monospace';
    ctx.fillText('IAS', x, cy - boxH / 2 - 6);
  }

  _drawAltitudeTape(ctx, x, cy, alt, agl, vsi, color, cyan) {
    const boxW = 70;
    const boxH = 190;
    ctx.fillStyle = 'rgba(6, 16, 24, 0.56)';
    ctx.fillRect(x - boxW / 2, cy - boxH / 2, boxW, boxH);
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.45)';
    ctx.strokeRect(x - boxW / 2, cy - boxH / 2, boxW, boxH);

    ctx.save();
    ctx.beginPath();
    ctx.rect(x - boxW / 2, cy - boxH / 2, boxW, boxH);
    ctx.clip();

    const pxPerM = 1.4;
    ctx.font = '11px monospace';
    ctx.textAlign = 'left';
    const base = Math.floor(alt / 20) * 20;
    for (let a = base - 80; a <= base + 80; a += 20) {
      if (a < 0) continue;
      const y = cy - (a - alt) * pxPerM;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - boxW / 2, y);
      ctx.lineTo(x - boxW / 2 + 10, y);
      ctx.stroke();
      if (a % 40 === 0) {
        ctx.fillStyle = color;
        ctx.fillText(String(a), x - boxW / 2 + 14, y + 4);
      }
    }
    ctx.restore();

    // Digital readout
    ctx.fillStyle = 'rgba(6, 16, 24, 0.92)';
    ctx.fillRect(x - boxW / 2 - 4, cy - 13, boxW + 8, 26);
    ctx.strokeStyle = color;
    ctx.strokeRect(x - boxW / 2 - 4, cy - 13, boxW + 8, 26);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(alt)} M`, x, cy + 5);

    ctx.fillStyle = cyan;
    ctx.font = 'bold 10px monospace';
    ctx.fillText('ALT', x, cy - boxH / 2 - 6);

    // AGL & VSI below tape
    ctx.fillStyle = '#d7eef8';
    ctx.font = '11px monospace';
    ctx.fillText(`AGL ${Math.round(agl)}m`, x, cy + boxH / 2 + 16);
    const vsiSign = vsi >= 0 ? '+' : '';
    ctx.fillStyle = vsi < -6 ? '#ffb03b' : color;
    ctx.fillText(`VSI ${vsiSign}${vsi.toFixed(1)}`, x, cy + boxH / 2 + 31);
  }

  _drawSystemsPanel(ctx, x, y, physics, missionMgr, cameraMode, green, cyan, amber, warn) {
    ctx.fillStyle = 'rgba(6, 16, 24, 0.72)';
    ctx.fillRect(x, y, 224, 128);
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.35)';
    ctx.strokeRect(x, y, 224, 128);

    const drawBar = (label, pct, barColor, rowY, extra = '') => {
      ctx.fillStyle = '#9ec5d8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(label, x + 10, rowY);

      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 58, rowY - 9, 100, 10);
      ctx.fillStyle = barColor;
      ctx.fillRect(x + 58, rowY - 9, Math.max(0, Math.min(100, pct)), 10);

      ctx.fillStyle = '#ffffff';
      ctx.fillText(extra || `${Math.round(pct)}%`, x + 166, rowY);
    };

    const thrPct = physics.throttle * 100;
    drawBar('THR', thrPct, thrPct > 85 ? amber : cyan, y + 22, thrPct > 85 ? `${Math.round(thrPct)}% AB` : `${Math.round(thrPct)}%`);
    drawBar('FUEL', physics.fuel, physics.lowFuel ? warn : green, y + 44);
    drawBar('HULL', physics.hull, physics.hull < 40 ? warn : green, y + 66);

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = physics.gearDown ? green : '#7f9aad';
    ctx.fillText(`GEAR: ${physics.gearDown ? 'DOWN' : 'UP'}`, x + 10, y + 92);

    ctx.fillStyle = physics.flaps ? amber : '#7f9aad';
    ctx.fillText(`FLAPS: ${physics.flaps ? 'LAND' : 'UP'}`, x + 115, y + 92);

    ctx.fillStyle = physics.airbrake ? warn : '#7f9aad';
    ctx.fillText(`BRK: ${physics.airbrake ? 'ON' : 'OFF'}`, x + 10, y + 112);

    ctx.fillStyle = cyan;
    ctx.fillText(`CAM: ${cameraMode.toUpperCase()}`, x + 115, y + 112);
  }

  _drawMiniRadar(ctx, cx, cy, r, physics, wp, green, amber) {
    ctx.fillStyle = 'rgba(6, 16, 24, 0.72)';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Inner range ring
    ctx.strokeStyle = 'rgba(88, 213, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    const scale = r / 1800; // 1800m radar radius
    const hdgRad = (physics.heading * Math.PI) / 180;
    const cosH = Math.cos(hdgRad);
    const sinH = Math.sin(hdgRad);

    const toRadar = (wx, wz) => {
      const dx = wx - physics.position.x;
      const dz = wz - physics.position.z;
      // Rotate into aircraft heading-up frame
      const rx = dx * cosH + dz * sinH;
      const ry = -dx * sinH + dz * cosH;
      return {
        x: cx + Math.max(-r + 6, Math.min(r - 6, rx * scale)),
        y: cy + Math.max(-r + 6, Math.min(r - 6, ry * scale)),
      };
    };

    // Runway marker
    const rwyPos = toRadar(0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(rwyPos.x - 2, rwyPos.y - 5, 4, 10);

    // Active waypoint dot + distance readout
    if (wp) {
      const wpPos = toRadar(wp.pos.x, wp.pos.z);
      ctx.fillStyle = amber;
      ctx.beginPath();
      ctx.arc(wpPos.x, wpPos.y, 4.5, 0, Math.PI * 2);
      ctx.fill();

      const distM = Math.round(physics.position.distanceTo(wp.pos));
      const distLabel = distM >= 1000 ? `${(distM / 1000).toFixed(1)} KM` : `${distM} M`;
      ctx.fillStyle = amber;
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`WPT ${distLabel}`, cx, cy - r - 8);
    }

    // Center aircraft triangle
    ctx.fillStyle = green;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }

  _drawWarnings(ctx, cx, y, physics, warn, amber) {
    const alerts = [];
    if (physics.stalling) alerts.push({ text: 'STALL — NOSE DOWN / ADD POWER', color: warn });
    else if (physics.gearWarning) alerts.push({ text: 'GEAR UP — PRESS [G] TO EXTEND', color: amber });
    else if (physics.lowFuel) alerts.push({ text: 'LOW FUEL — RTB FOR REFUEL', color: amber });
    else if (physics.overspeed) alerts.push({ text: 'OVERSPEED — REDUCE THROTTLE', color: amber });

    if (alerts.length === 0) return;
    const a = alerts[0];
    ctx.fillStyle = 'rgba(10, 14, 18, 0.85)';
    ctx.fillRect(cx - 150, y - 16, 300, 28);
    ctx.strokeStyle = a.color;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 150, y - 16, 300, 28);
    ctx.fillStyle = a.color;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(a.text, cx, y + 3);
  }
}
