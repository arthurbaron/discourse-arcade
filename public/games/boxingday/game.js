/* Boxing Day for the Discourse arcade. One run, one score: no in-game restart.
 *
 * Santa's sleigh holds its place in the sky while the town scrolls past
 * underneath. A tap drops a present, which falls straight down while the
 * chimneys keep coming, so every drop is a lead: let go before the chimney
 * arrives, by an amount that depends on how far it has to fall.
 *
 * Every house wants a present. One that lands on a roof or in the snow is a
 * miss, and so is a house the sleigh passes without delivering. Three misses
 * end the run. The town speeds up and the chimneys narrow with every
 * delivery, and from the tenth on a wind picks up that pushes presents
 * sideways. The wind is never hidden: the snow and the chimney smoke lean
 * with it.
 *
 * The scene keeps its own night palette rather than the host's theme colours,
 * because a seasonal game that looks like the rest of the arcade is not
 * seasonal.
 */
(function () {
  "use strict";

  let A = window.Arcade;

  let STEP_MS = 16;

  // Everything is a fraction of the square board.
  let SLEIGH_X = 0.3;
  let SLEIGH_Y = 0.2;
  let GROUND_Y = 0.93;
  let PRESENT = 0.042;
  let GRAVITY = 0.00042;

  let SPEED_START = 0.0034;
  let SPEED_PER = 0.00009;
  let SPEED_MAX = 0.0072;

  let CHIMNEY_START = 0.075;
  let CHIMNEY_PER = 0.0009;
  let CHIMNEY_MIN = 0.048;

  let WIND_FROM = 10;
  let WIND_MAX = 0.0011;

  // The naughty list: from the fifth delivery, about one house in five is
  // dark, and that one gets no present. Skipping it is free; a present down
  // its chimney costs a life. Never two in a row, so the rhythm survives.
  let NAUGHTY_FROM = 5;
  let NAUGHTY_CHANCE = 0.2;
  let WINDOW_DARK = "#12151f";

  let LIVES = 3;

  // Deliveries in a row. Every STREAK_LIFE of them wins a lost life back, so
  // a clean spell can undo an early slip. It never takes you past LIVES.
  let STREAK_LIFE = 10;
  // Long enough for the sleigh to come down and lie in the snow a moment
  // before the board says it is over.
  let OVER_STEPS = 120;

  let SKY_TOP = "#0b1430";
  let SKY_LOW = "#26457e";
  let FAR_HILL = "#1a2f5a";
  let FAR_TREE = "#142748";
  let SNOW = "#eef3fb";
  let SNOW_SHADE = "#c9d6ea";
  let ROOF = "#2d3142";
  let WINDOW = "#f6c86b";
  let WINDOW_LIT = "#ffe7a3";
  let GOLD = "#f2c14e";
  let WALLS = ["#7a3b2e", "#5b4636", "#3e5a7a", "#6b4a6e", "#4f6b4a"];
  let LIGHTS = ["#e0314b", "#3fbf6b", "#f2c14e", "#4aa3f0"];
  let BOXES = [
    { box: "#c8102e", ribbon: "#f2c14e" },
    { box: "#1f7a4d", ribbon: "#f5f5f5" },
    { box: "#2a5caa", ribbon: "#f2c14e" },
    { box: "#f2c14e", ribbon: "#c8102e" },
  ];

  let stage = document.getElementById("stage");
  let view = A.canvas(document.getElementById("view"));
  let scoreEl = document.getElementById("score");
  let overEl = document.getElementById("over");

  let alive = true;
  let score = 0;
  let lives = LIVES;
  let streak = 0;
  let bestStreak = 0;
  let lifeFlash = 0; // steps left on the regained-life pop, and which one
  let lifeFlashIndex = -1;
  let tick = 0;
  let crash = null; // the sleigh coming down at the end: { dy, vy, rot, landed, shake }
  let ending = 0;
  let farOffset = 0;
  let wind = 0;
  let windTarget = 0;

  let houses = [];
  let trees = [];
  let present = null; // the one in the air: { x, y, vy, rot, look }
  let tumbles = []; // missed presents bouncing away
  let sparks = [];
  let popups = [];
  let nextLook = 0;

  // Gusts: thin swirls blowing through the sky with the wind, more and
  // brighter the harder it blows, none at all in still air. The snow and the
  // smoke lean with the wind too, but a light breeze barely bends them, and a
  // light breeze is exactly what puts a present just beside the chimney.
  let gusts = [];
  let naughtyIntroShown = false;
  let forceNaughty = false; // set by the specs, to get a naughty house on demand

  let flakes = [];
  for (let i = 0; i < 80; i++) {
    flakes.push({
      x: Math.random(),
      y: Math.random(),
      r: 0.0018 + Math.random() * 0.0034,
      fall: 0.0007 + Math.random() * 0.0012,
      phase: Math.random() * Math.PI * 2,
    });
  }

  let stars = [];
  for (let i = 0; i < 55; i++) {
    stars.push({
      x: Math.random(),
      y: Math.random() * 0.5,
      r: 0.001 + Math.random() * 0.0022,
      phase: Math.random() * Math.PI * 2,
    });
  }

  // The far ridge repeats every FAR_SPAN, so it scrolls forever from a fixed
  // handful of pines.
  let FAR_SPAN = 1.6;
  let farPines = [];
  for (let x = 0; x < FAR_SPAN; x += 0.05 + Math.random() * 0.07) {
    farPines.push({ x, h: 0.05 + Math.random() * 0.06 });
  }

  function speed() {
    return Math.min(SPEED_MAX, SPEED_START + score * SPEED_PER);
  }

  function chimneyWidth() {
    return Math.max(CHIMNEY_MIN, CHIMNEY_START - score * CHIMNEY_PER);
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function makeHouse(x, naughty) {
    let w = rand(0.2, 0.28);
    let bodyTop = rand(0.66, 0.76);
    let roofH = rand(0.07, 0.11);
    let house = {
      x,
      w,
      bodyTop,
      roofH,
      wall: WALLS[Math.floor(Math.random() * WALLS.length)],
      lightShift: Math.floor(Math.random() * 4),
      delivered: false,
      passed: false,
      naughty: !!naughty,
      chW: chimneyWidth(),
      chOffset: Math.random() < 0.5 ? 0.3 : 0.7,
      chRise: rand(0.045, 0.08),
      smoke: [],
    };
    return house;
  }

  function overhang() {
    return 0.016;
  }

  function roofY(house, sx) {
    let ov = overhang();
    let half = house.w / 2 + ov;
    let mid = house.x + house.w / 2;
    if (sx < mid - half || sx > mid + half) {
      return null;
    }
    let peak = house.bodyTop - house.roofH;
    return peak + (Math.abs(sx - mid) / half) * house.roofH;
  }

  function chimneyX(house) {
    return house.x + house.w * house.chOffset;
  }

  function chimneyTop(house) {
    return roofY(house, chimneyX(house)) - house.chRise;
  }

  function surfaceAt(sx) {
    let y = GROUND_Y;
    for (let i = 0; i < houses.length; i++) {
      let r = roofY(houses[i], sx);
      if (r !== null && r < y) {
        y = r;
      }
      // The chimney stack itself is solid too.
      let h = houses[i];
      let cx = chimneyX(h);
      if (Math.abs(sx - cx) <= h.chW / 2 && chimneyTop(h) < y) {
        y = chimneyTop(h);
      }
    }
    return y;
  }

  function spawn() {
    let last = houses[houses.length - 1];
    // The first house starts close, so the opening second is never empty.
    let edge = last ? last.x + last.w : 0.66;
    if (edge > 1.3) {
      return;
    }
    // The gap varies so the rhythm cannot be learned as a metronome. It never
    // drops below what one fall at top speed needs, so no house is unreachable.
    let gap = last ? rand(0.16, 0.34) : 0;
    if (gap > 0.24) {
      trees.push({
        x: edge + gap / 2,
        h: rand(0.11, 0.16),
        shift: Math.floor(Math.random() * 4),
      });
    }
    let naughty =
      forceNaughty ||
      (score >= NAUGHTY_FROM &&
        !(last && last.naughty) &&
        Math.random() < NAUGHTY_CHANCE);
    forceNaughty = false;
    houses.push(makeHouse(edge + gap, naughty));
    if (score >= WIND_FROM) {
      let strength = Math.min(WIND_MAX, (score - WIND_FROM + 3) * 0.0001);
      windTarget = rand(-1, 1) * strength;
    }
  }

  function setScore(value) {
    score = value;
    scoreEl.textContent = String(score);
  }

  // Quick popups drift up as they fade. Long notices stay put, or over their
  // lifetime they would float up into the sleigh.
  function popup(text, x, y, color, life) {
    popups.push({
      text,
      x,
      y,
      life: life || 46,
      color,
      rise: life ? 0 : 0.0012,
    });
  }

  function loseLife(x, y, text) {
    lives -= 1;
    streak = 0;
    popup(text || "Missed", x, y, SNOW_SHADE);
    if (lives <= 0 && alive) {
      alive = false;
      ending = OVER_STEPS;
      startCrash();
    }
  }

  // Game over is the sleigh nosediving into the snow, spilling the sack on
  // the way down.
  function startCrash() {
    crash = { dy: 0, vy: -0.004, rot: 0, landed: false, shake: 0 };
    present = null;
    for (let i = 0; i < 5; i++) {
      tumbles.push({
        x: SLEIGH_X - 0.035,
        y: SLEIGH_Y,
        vx: rand(-0.005, 0.004),
        vy: rand(-0.013, -0.006),
        rot: rand(0, 6),
        look: BOXES[(nextLook + i) % BOXES.length],
        life: OVER_STEPS + 20,
      });
    }
  }

  function stepCrash() {
    if (!crash || crash.landed) {
      if (crash && crash.shake > 0) {
        crash.shake--;
      }
      return;
    }
    crash.vy += 0.0006;
    crash.dy += crash.vy;
    crash.rot = Math.min(0.8, crash.rot + 0.03);
    if (SLEIGH_Y + crash.dy >= GROUND_Y - 0.035) {
      crash.dy = GROUND_Y - 0.035 - SLEIGH_Y;
      crash.landed = true;
      crash.shake = 14;
      for (let i = 0; i < 26; i++) {
        let angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
        let v = rand(0.003, 0.009);
        sparks.push({
          x: SLEIGH_X + rand(-0.04, 0.06),
          y: GROUND_Y - 0.01,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: rand(30, 50),
          color: "#ffffff",
        });
      }
    }
  }

  // A drop within this share of the chimney's width from dead centre counts
  // as perfect. Purely a reward for the eye: it scores the same.
  let PERFECT_SHARE = 0.12;

  function deliver(house, offset) {
    house.delivered = true;
    setScore(score + 1);
    let cx = chimneyX(house);
    let top = chimneyTop(house);
    for (let i = 0; i < 16; i++) {
      let angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      let v = rand(0.003, 0.008);
      sparks.push({
        x: cx,
        y: top,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: rand(26, 44),
      });
    }
    let perfect = offset <= house.chW * PERFECT_SHARE;
    if (perfect) {
      for (let i = 0; i < 10; i++) {
        let angle = rand(-Math.PI * 0.8, -Math.PI * 0.2);
        let v = rand(0.006, 0.011);
        sparks.push({
          x: cx,
          y: top,
          vx: Math.cos(angle) * v,
          vy: Math.sin(angle) * v,
          life: rand(34, 52),
          color: "#ffffff",
        });
      }
    }
    popup(perfect ? "Perfect" : "+1", cx, top - 0.05, GOLD);

    streak += 1;
    bestStreak = Math.max(bestStreak, streak);
    if (streak % STREAK_LIFE === 0 && lives < LIVES) {
      lifeFlashIndex = lives;
      lives += 1;
      lifeFlash = 50;
      popup("Extra life", cx, top - 0.1, "#ffffff");
    } else if (streak % 5 === 0) {
      popup(streak + " in a row", cx, top - 0.1, "#ffffff");
    }

    // The wind is shown by the snow and the smoke, but a change of rules
    // deserves a word too, or the first drifting present feels like a bug.
    if (score === WIND_FROM) {
      popup("Wind picking up", 0.62, 0.36, "#ffffff", 110);
    }
  }

  // A present down a naughty chimney: a puff of soot and a life gone.
  function naughtyHit(house) {
    house.passed = true;
    let cx = chimneyX(house);
    let top = chimneyTop(house);
    for (let i = 0; i < 18; i++) {
      let angle = rand(-Math.PI * 0.95, -Math.PI * 0.05);
      let v = rand(0.002, 0.006);
      sparks.push({
        x: cx,
        y: top,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v,
        life: rand(30, 50),
        color: "#2b2b33",
      });
    }
    loseLife(cx, top - 0.05, "Naughty!");
  }

  function drop() {
    if (!alive || present) {
      return;
    }
    present = {
      x: SLEIGH_X - 0.035,
      y: SLEIGH_Y + 0.01,
      vy: 0,
      rot: rand(-0.2, 0.2),
      look: BOXES[nextLook % BOXES.length],
    };
    nextLook++;
  }

  // How far ahead of the drop point a chimney has to be for a present let go
  // right now to reach it: the fall time times the scroll speed.
  function leadFor(house) {
    let start = SLEIGH_Y + 0.01 + PRESENT / 2;
    let fall = Math.sqrt(
      (2 * Math.max(0, chimneyTop(house) - start)) / GRAVITY
    );
    return fall * speed();
  }

  // After a miss, the house it was meant for: the unsettled house whose
  // chimney is nearest to where the present came down. If a fresh present can
  // no longer reach that chimney, the miss settles the house, so one bad drop
  // never costs two lives: the present on the roof, then the house passing
  // undelivered. A house still in reach stays open, because the player can
  // try again.
  function claimAfterMiss(landedX) {
    let target = null;
    let nearest = Infinity;
    for (let i = 0; i < houses.length; i++) {
      let h = houses[i];
      if (h.naughty || h.delivered || h.passed) {
        continue;
      }
      let d = Math.abs(chimneyX(h) - landedX);
      if (d < nearest) {
        nearest = d;
        target = h;
      }
    }
    let dropX = SLEIGH_X - 0.035;
    if (target && chimneyX(target) - dropX < leadFor(target) - target.chW / 2) {
      target.passed = true;
    }
  }

  function stepPresent() {
    if (!present) {
      return;
    }
    let prevBottom = present.y + PRESENT / 2;
    present.vy += GRAVITY;
    present.y += present.vy;
    present.x += wind * 1.2;
    present.rot += 0.02;
    let bottom = present.y + PRESENT / 2;

    for (let i = 0; i < houses.length; i++) {
      let h = houses[i];
      if (h.delivered || h.passed) {
        continue;
      }
      let top = chimneyTop(h);
      if (prevBottom < top && bottom >= top) {
        let reach = h.chW / 2 - PRESENT * 0.15;
        let offset = Math.abs(present.x - chimneyX(h));
        if (offset <= reach) {
          if (h.naughty) {
            naughtyHit(h);
          } else {
            deliver(h, offset);
          }
          present = null;
          return;
        }
      }
    }

    if (bottom >= surfaceAt(present.x)) {
      tumbles.push({
        x: present.x,
        y: present.y,
        vx: rand(-0.004, -0.001),
        vy: -0.006,
        rot: present.rot,
        look: present.look,
        life: 60,
      });
      claimAfterMiss(present.x);
      loseLife(present.x, present.y - 0.05);
      present = null;
    }
  }

  function windStrength() {
    return Math.min(1, Math.abs(wind) / WIND_MAX);
  }

  function stepGusts() {
    let strength = windStrength();
    if (
      strength > 0.12 &&
      gusts.length < 4 &&
      Math.random() < strength * 0.05
    ) {
      let dir = wind > 0 ? 1 : -1;
      gusts.push({
        x: dir > 0 ? rand(-0.1, 0.55) : rand(0.45, 1.1),
        y: rand(0.28, 0.58),
        len: rand(0.09, 0.16),
        dir,
        phase: rand(0, Math.PI * 2),
        life: 80,
        max: 80,
      });
    }
    for (let i = gusts.length - 1; i >= 0; i--) {
      let g = gusts[i];
      g.x += g.dir * (0.004 + strength * 0.006);
      g.life--;
      if (g.life <= 0) {
        gusts.splice(i, 1);
      }
    }
  }

  function step() {
    tick++;

    if (ending > 0) {
      ending--;
      if (ending === 0) {
        overEl.textContent = "Game over";
        overEl.classList.add("visible");
        A.submit(score);
      }
    }

    let v = alive ? speed() : speed() * Math.max(0, ending / OVER_STEPS);
    wind += (windTarget - wind) * 0.02;
    stepGusts();
    farOffset = (farOffset + v * 0.25) % FAR_SPAN;

    for (let i = 0; i < houses.length; i++) {
      let h = houses[i];
      h.x -= v;

      if (
        !h.delivered &&
        !h.passed &&
        !present &&
        chimneyX(h) + h.chW / 2 < SLEIGH_X - PRESENT
      ) {
        h.passed = true;
        // Skipping a naughty house is the right call, so it costs nothing.
        if (alive && !h.naughty) {
          loseLife(chimneyX(h), chimneyTop(h) - 0.04);
        }
      }

      // The first naughty house explains itself as it comes into view.
      if (h.naughty && !naughtyIntroShown && chimneyX(h) < 0.95 && alive) {
        naughtyIntroShown = true;
        popup("Naughty list: skip the dark houses", 0.5, 0.36, "#ffffff", 150);
      }

      // A cold house: no fire, no smoke.
      if (tick % 9 === 0 && !h.naughty) {
        h.smoke.push({ x: chimneyX(h), y: chimneyTop(h), r: 0.008, life: 70 });
      }
      for (let j = h.smoke.length - 1; j >= 0; j--) {
        let p = h.smoke[j];
        p.x += wind * 6 - v + 0.0002;
        p.y -= 0.0011;
        p.r += 0.00018;
        p.life--;
        if (p.life <= 0) {
          h.smoke.splice(j, 1);
        }
      }
    }
    houses = houses.filter(function (h) {
      return h.x + h.w > -0.3;
    });
    for (let i = 0; i < trees.length; i++) {
      trees[i].x -= v;
    }
    trees = trees.filter(function (t) {
      return t.x > -0.2;
    });
    if (alive) {
      spawn();
    }

    stepPresent();
    stepCrash();
    if (lifeFlash > 0) {
      lifeFlash--;
    }

    for (let i = tumbles.length - 1; i >= 0; i--) {
      let t = tumbles[i];
      t.vy += GRAVITY * 1.4;
      t.x += t.vx - v;
      t.y = Math.min(GROUND_Y - PRESENT / 2, t.y + t.vy);
      t.rot += 0.12;
      t.life--;
      if (t.life <= 0) {
        tumbles.splice(i, 1);
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      let p = sparks[i];
      p.vy += 0.0002;
      p.x += p.vx - v;
      p.y += p.vy;
      p.life--;
      if (p.life <= 0) {
        sparks.splice(i, 1);
      }
    }

    for (let i = popups.length - 1; i >= 0; i--) {
      popups[i].y -= popups[i].rise;
      popups[i].life--;
      if (popups[i].life <= 0) {
        popups.splice(i, 1);
      }
    }

    for (let i = 0; i < flakes.length; i++) {
      let f = flakes[i];
      f.y += f.fall;
      f.x += Math.sin(tick * 0.02 + f.phase) * 0.0004 + wind * 5 - v * 0.15;
      if (f.y > 1) {
        f.y = -0.02;
        f.x = Math.random();
      }
      if (f.x < -0.02) {
        f.x += 1.04;
      } else if (f.x > 1.02) {
        f.x -= 1.04;
      }
    }
  }

  // Drawing. s is the board size in pixels; everything else is a fraction.

  function drawSky(ctx, s) {
    let sky = ctx.createLinearGradient(0, 0, 0, s);
    sky.addColorStop(0, SKY_TOP);
    sky.addColorStop(1, SKY_LOW);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, s, s);

    for (let i = 0; i < stars.length; i++) {
      let st = stars[i];
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(tick * 0.04 + st.phase);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(st.x * s, st.y * s, st.r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // The moon, with a soft halo.
    let mx = 0.83 * s;
    let my = 0.14 * s;
    let halo = ctx.createRadialGradient(mx, my, 0.03 * s, mx, my, 0.16 * s);
    halo.addColorStop(0, "rgba(255, 244, 214, 0.28)");
    halo.addColorStop(1, "rgba(255, 244, 214, 0)");
    ctx.fillStyle = halo;
    ctx.fillRect(mx - 0.16 * s, my - 0.16 * s, 0.32 * s, 0.32 * s);
    ctx.fillStyle = "#f7f0d8";
    ctx.beginPath();
    ctx.arc(mx, my, 0.055 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(0, 0, 0, 0.06)";
    ctx.beginPath();
    ctx.arc(mx - 0.015 * s, my + 0.012 * s, 0.012 * s, 0, Math.PI * 2);
    ctx.arc(mx + 0.02 * s, my - 0.018 * s, 0.008 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function pine(ctx, s, x, base, h, fill, snowTop) {
    let w = h * 0.62;
    for (let tier = 0; tier < 3; tier++) {
      let ty = base - h * (0.18 + tier * 0.27);
      let tw = w * (1 - tier * 0.25);
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.moveTo((x - tw / 2) * s, ty * s);
      ctx.lineTo(x * s, (ty - h * 0.42) * s);
      ctx.lineTo((x + tw / 2) * s, ty * s);
      ctx.closePath();
      ctx.fill();
      if (snowTop) {
        ctx.fillStyle = SNOW;
        ctx.beginPath();
        ctx.moveTo((x - tw * 0.18) * s, (ty - h * 0.3) * s);
        ctx.lineTo(x * s, (ty - h * 0.42) * s);
        ctx.lineTo((x + tw * 0.18) * s, (ty - h * 0.3) * s);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawGusts(ctx, s) {
    let strength = windStrength();
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = Math.max(1, s * 0.0035);
    ctx.lineCap = "round";
    for (let i = 0; i < gusts.length; i++) {
      let g = gusts[i];
      let fade = Math.min(1, g.life / 20, (g.max - g.life) / 20);
      ctx.globalAlpha = (0.18 + 0.3 * strength) * fade;
      let x0 = g.x - (g.dir * g.len) / 2;
      let x1 = g.x + (g.dir * g.len) / 2;
      ctx.beginPath();
      ctx.moveTo(x0 * s, g.y * s);
      for (let k = 1; k <= 10; k++) {
        let f = k / 10;
        let y = g.y + Math.sin(f * Math.PI * 2 + g.phase) * g.len * 0.05;
        ctx.lineTo((x0 + (x1 - x0) * f) * s, y * s);
      }
      // A small curl at the downwind end, the classic drawn gust.
      let r = g.len * 0.09;
      let endY = g.y + Math.sin(Math.PI * 2 + g.phase) * g.len * 0.05;
      if (g.dir > 0) {
        ctx.arc(
          x1 * s,
          (endY - r) * s,
          r * s,
          Math.PI / 2,
          -Math.PI * 0.9,
          true
        );
      } else {
        ctx.arc(
          x1 * s,
          (endY - r) * s,
          r * s,
          Math.PI / 2,
          Math.PI * 1.9,
          false
        );
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFar(ctx, s) {
    ctx.fillStyle = FAR_HILL;
    ctx.beginPath();
    ctx.moveTo(0, 0.8 * s);
    for (let x = 0; x <= 1.0001; x += 0.05) {
      let wx = x + farOffset;
      ctx.lineTo(
        x * s,
        (0.76 + Math.sin(wx * 4.1) * 0.025 + Math.sin(wx * 9.3) * 0.01) * s
      );
    }
    ctx.lineTo(s, s);
    ctx.lineTo(0, s);
    ctx.closePath();
    ctx.fill();

    for (let k = 0; k < 2; k++) {
      for (let i = 0; i < farPines.length; i++) {
        let x = farPines[i].x - farOffset + k * FAR_SPAN;
        if (x < -0.05 || x > 1.05) {
          continue;
        }
        pine(ctx, s, x, 0.8, farPines[i].h, FAR_TREE, false);
      }
    }
  }

  function bulbs(ctx, s, points, shift) {
    for (let i = 0; i < points.length; i++) {
      let c = LIGHTS[(i + shift) % LIGHTS.length];
      let on = 0.65 + 0.35 * Math.sin(tick * 0.08 + i * 1.7);
      ctx.globalAlpha = on;
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(points[i][0] * s, points[i][1] * s, 0.0055 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawTree(ctx, s, t) {
    pine(ctx, s, t.x, GROUND_Y + 0.005, t.h, "#1f5a3c", true);
    let pts = [];
    for (let i = 0; i < 7; i++) {
      let f = (i + 1) / 8;
      let y = GROUND_Y - t.h * (0.15 + f * 0.65);
      let spread = t.h * 0.62 * (1 - f) * 0.4;
      pts.push([t.x + (i % 2 ? spread : -spread), y]);
    }
    bulbs(ctx, s, pts, t.shift);
    // A small star on top.
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(t.x * s, (GROUND_Y - t.h * 1.0) * s, 0.007 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawHouse(ctx, s, h) {
    let x = h.x;
    let w = h.w;
    let ov = overhang();
    let peakY = h.bodyTop - h.roofH;
    let mid = x + w / 2;

    // Walls. A naughty house has its lights off, so it sits in shadow.
    ctx.fillStyle = h.naughty ? "#2c2a33" : h.wall;
    ctx.fillRect(
      x * s,
      h.bodyTop * s,
      w * s,
      (GROUND_Y - h.bodyTop + 0.01) * s
    );

    // Windows, warmer once the house has had its present.
    let winW = w * 0.2;
    let winH = Math.min(0.06, (GROUND_Y - h.bodyTop) * 0.32);
    let winY = h.bodyTop + 0.03;
    let lit = h.naughty ? WINDOW_DARK : h.delivered ? WINDOW_LIT : WINDOW;
    [x + w * 0.14, x + w * 0.66].forEach(function (wx, side) {
      if (h.naughty) {
        // A scowl: each window's top edge slopes down toward the middle of
        // the house, like two frowning eyes.
        let drop = winH * 0.45;
        let inner = side === 0 ? wx + winW : wx;
        let outer = side === 0 ? wx : wx + winW;
        ctx.fillStyle = WINDOW_DARK;
        ctx.beginPath();
        ctx.moveTo(outer * s, winY * s);
        ctx.lineTo(inner * s, (winY + drop) * s);
        ctx.lineTo(inner * s, (winY + winH) * s);
        ctx.lineTo(outer * s, (winY + winH) * s);
        ctx.closePath();
        ctx.fill();
        // A heavy brow of snow along that slope.
        ctx.strokeStyle = SNOW;
        ctx.lineWidth = 0.006 * s;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(
          (outer + (side === 0 ? -0.004 : 0.004)) * s,
          (winY - 0.006) * s
        );
        ctx.lineTo(
          (inner + (side === 0 ? 0.004 : -0.004)) * s,
          (winY + drop - 0.004) * s
        );
        ctx.stroke();
      } else {
        if (h.delivered) {
          ctx.fillStyle = "rgba(255, 220, 130, 0.25)";
          ctx.fillRect(
            (wx - 0.01) * s,
            (winY - 0.01) * s,
            (winW + 0.02) * s,
            (winH + 0.02) * s
          );
        }
        ctx.fillStyle = lit;
        ctx.fillRect(wx * s, winY * s, winW * s, winH * s);
        ctx.fillStyle = h.wall;
        ctx.fillRect(
          (wx + winW / 2 - 0.002) * s,
          winY * s,
          0.004 * s,
          winH * s
        );
        ctx.fillRect(
          wx * s,
          (winY + winH / 2 - 0.002) * s,
          winW * s,
          0.004 * s
        );
      }
      // Snow on the sill.
      ctx.fillStyle = SNOW;
      ctx.fillRect(
        (wx - 0.004) * s,
        (winY + winH) * s,
        (winW + 0.008) * s,
        0.006 * s
      );
    });

    // Door, with a wreath unless the house is on the naughty list.
    let doorW = w * 0.18;
    let doorX = mid - doorW / 2;
    let doorTop = GROUND_Y - Math.min(0.09, (GROUND_Y - h.bodyTop) * 0.55);
    ctx.fillStyle = "#3a2418";
    ctx.fillRect(doorX * s, doorTop * s, doorW * s, (GROUND_Y - doorTop) * s);
    if (!h.naughty) {
      ctx.strokeStyle = "#2f7a46";
      ctx.lineWidth = 0.006 * s;
      ctx.beginPath();
      ctx.arc(mid * s, (doorTop + 0.022) * s, 0.011 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#c8102e";
      ctx.beginPath();
      ctx.arc(mid * s, (doorTop + 0.033) * s, 0.0035 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    let cx = chimneyX(h);
    let top = chimneyTop(h);

    // Roof.
    ctx.fillStyle = ROOF;
    ctx.beginPath();
    ctx.moveTo((x - ov) * s, (h.bodyTop + 0.004) * s);
    ctx.lineTo(mid * s, peakY * s);
    ctx.lineTo((x + w + ov) * s, (h.bodyTop + 0.004) * s);
    ctx.closePath();
    ctx.fill();

    // A thick blanket of snow along both slopes.
    ctx.strokeStyle = SNOW;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = 0.016 * s;
    ctx.beginPath();
    ctx.moveTo((x - ov + 0.006) * s, (h.bodyTop - 0.004) * s);
    ctx.lineTo(mid * s, (peakY - 0.002) * s);
    ctx.lineTo((x + w + ov - 0.006) * s, (h.bodyTop - 0.004) * s);
    ctx.stroke();

    // Fairy lights along the eaves.
    let pts = [];
    let n = 9;
    for (let i = 0; i <= n; i++) {
      let f = i / n;
      let px = x - ov + f * (w + ov * 2);
      pts.push([px, roofY(h, px) + 0.012]);
    }
    if (!h.naughty) {
      bulbs(ctx, s, pts, h.lightShift);
    }

    // The chimney stack in front of the roof, so the roof never hides it.
    ctx.fillStyle = "#8c3f2f";
    // Down to the lower of the two roof points under it, so no sky shows
    // beneath the downhill edge.
    let roofAtC =
      Math.max(roofY(h, cx - h.chW / 2), roofY(h, cx + h.chW / 2)) + 0.004;
    ctx.fillRect((cx - h.chW / 2) * s, top * s, h.chW * s, (roofAtC - top) * s);
    ctx.fillStyle = "rgba(0, 0, 0, 0.18)";
    for (let by = top + 0.016; by < roofAtC; by += 0.016) {
      ctx.fillRect((cx - h.chW / 2) * s, by * s, h.chW * s, 0.002 * s);
    }
    ctx.fillStyle = "#1a1012";
    ctx.fillRect(
      (cx - h.chW / 2 + 0.006) * s,
      (top - 0.002) * s,
      (h.chW - 0.012) * s,
      0.006 * s
    );
    ctx.fillStyle = SNOW;
    ctx.beginPath();
    ctx.roundRect(
      (cx - h.chW / 2 - 0.005) * s,
      (top - 0.006) * s,
      (h.chW + 0.01) * s,
      0.008 * s,
      0.004 * s
    );
    ctx.fill();
  }

  function drawSmoke(ctx, s, h) {
    for (let j = 0; j < h.smoke.length; j++) {
      let p = h.smoke[j];
      ctx.globalAlpha = (p.life / 70) * 0.28;
      ctx.fillStyle = h.delivered ? "#ffe9b0" : "#dfe6f2";
      ctx.beginPath();
      ctx.arc(p.x * s, p.y * s, p.r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawPresent(ctx, s, x, y, rot, look, size) {
    let half = (size / 2) * s;
    ctx.save();
    ctx.translate(x * s, y * s);
    ctx.rotate(rot);
    ctx.fillStyle = look.box;
    ctx.fillRect(-half, -half, half * 2, half * 2);
    ctx.fillStyle = look.ribbon;
    ctx.fillRect(-half * 0.18, -half, half * 0.36, half * 2);
    ctx.fillRect(-half, -half * 0.18, half * 2, half * 0.36);
    // The bow.
    ctx.beginPath();
    ctx.ellipse(
      -half * 0.32,
      -half * 1.08,
      half * 0.34,
      half * 0.2,
      -0.5,
      0,
      Math.PI * 2
    );
    ctx.ellipse(
      half * 0.32,
      -half * 1.08,
      half * 0.34,
      half * 0.2,
      0.5,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();
  }

  function reindeer(ctx, s, x, y, phase) {
    let u = s * 0.01;
    let gallop = Math.sin(tick * 0.25 + phase);
    let px = x * s;
    let py = y * s;

    ctx.strokeStyle = "#6b4228";
    ctx.lineWidth = 0.45 * u;
    ctx.lineCap = "round";
    ctx.beginPath();
    // Legs, front pair and back pair swinging against each other.
    ctx.moveTo(px + 1.4 * u, py + 0.6 * u);
    ctx.lineTo(px + (1.8 + gallop * 0.9) * u, py + 2.4 * u);
    ctx.moveTo(px - 1.4 * u, py + 0.6 * u);
    ctx.lineTo(px + (-1.8 - gallop * 0.9) * u, py + 2.4 * u);
    ctx.stroke();

    ctx.fillStyle = "#8a5a3b";
    ctx.beginPath();
    ctx.ellipse(px, py, 2.1 * u, 1 * u, 0, 0, Math.PI * 2);
    ctx.fill();
    // Neck and head.
    ctx.beginPath();
    ctx.moveTo(px + 1.4 * u, py - 0.4 * u);
    ctx.lineTo(px + 2.4 * u, py - 1.9 * u);
    ctx.lineTo(px + 3.0 * u, py - 1.5 * u);
    ctx.lineTo(px + 2.0 * u, py + 0.2 * u);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(
      px + 3.0 * u,
      py - 1.9 * u,
      0.9 * u,
      0.55 * u,
      0.3,
      0,
      Math.PI * 2
    );
    ctx.fill();
    // Tail.
    ctx.fillStyle = "#f1e6d6";
    ctx.beginPath();
    ctx.arc(px - 2.1 * u, py - 0.3 * u, 0.4 * u, 0, Math.PI * 2);
    ctx.fill();
    // Antlers.
    ctx.strokeStyle = "#d9b98a";
    ctx.lineWidth = 0.3 * u;
    ctx.beginPath();
    ctx.moveTo(px + 2.6 * u, py - 2.3 * u);
    ctx.lineTo(px + 2.2 * u, py - 3.6 * u);
    ctx.moveTo(px + 2.4 * u, py - 3.0 * u);
    ctx.lineTo(px + 1.7 * u, py - 3.3 * u);
    ctx.moveTo(px + 2.9 * u, py - 2.4 * u);
    ctx.lineTo(px + 3.2 * u, py - 3.5 * u);
    ctx.stroke();
  }

  function drawSleigh(ctx, s) {
    let bob = crash ? 0 : Math.sin(tick * 0.05) * 0.008;
    let x = SLEIGH_X;
    let y = SLEIGH_Y + bob + (crash ? crash.dy : 0);
    let u = s * 0.01;
    let px = x * s;
    let py = y * s;

    ctx.save();
    if (crash) {
      ctx.translate(px, py);
      ctx.rotate(crash.rot);
      ctx.translate(-px, -py);
    }

    // Reins out to the two reindeer ahead.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.22 * u;
    ctx.beginPath();
    ctx.moveTo(px + 2.6 * u, py - 1.4 * u);
    ctx.lineTo(
      (x + 0.095) * s,
      (y - 0.016 + Math.sin(tick * 0.05 + 0.6) * 0.004) * s
    );
    ctx.lineTo(
      (x + 0.16) * s,
      (y - 0.02 + Math.sin(tick * 0.05 + 1.1) * 0.004) * s
    );
    ctx.stroke();
    reindeer(
      ctx,
      s,
      x + 0.075,
      y - 0.008 + Math.sin(tick * 0.05 + 0.6) * 0.004,
      0
    );
    reindeer(
      ctx,
      s,
      x + 0.14,
      y - 0.012 + Math.sin(tick * 0.05 + 1.1) * 0.004,
      1.4
    );

    // The sack, behind Santa.
    ctx.fillStyle = "#7a5230";
    ctx.beginPath();
    ctx.ellipse(
      px - 2.9 * u,
      py - 1.6 * u,
      1.9 * u,
      2.1 * u,
      -0.2,
      0,
      Math.PI * 2
    );
    ctx.fill();

    // Santa: coat, belt, face, beard, hat.
    ctx.fillStyle = "#c8102e";
    ctx.beginPath();
    ctx.ellipse(
      px - 0.2 * u,
      py - 1.6 * u,
      1.6 * u,
      1.9 * u,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = "#f1c7a5";
    ctx.beginPath();
    ctx.arc(px + 0.2 * u, py - 3.8 * u, 0.95 * u, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(
      px + 0.3 * u,
      py - 3.0 * u,
      1.0 * u,
      0.85 * u,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = "#c8102e";
    ctx.beginPath();
    ctx.moveTo(px - 0.8 * u, py - 4.3 * u);
    ctx.quadraticCurveTo(
      px - 0.6 * u,
      py - 6.2 * u,
      px - 2.0 * u,
      py - 5.6 * u
    );
    ctx.lineTo(px + 1.2 * u, py - 4.4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(px - 0.95 * u, py - 4.75 * u, 2.3 * u, 0.6 * u);
    ctx.beginPath();
    ctx.arc(px - 2.0 * u, py - 5.6 * u, 0.45 * u, 0, Math.PI * 2);
    ctx.fill();

    // The sleigh body, curling up at the front.
    ctx.fillStyle = "#b0122a";
    ctx.beginPath();
    ctx.moveTo(px - 4.8 * u, py - 1.2 * u);
    ctx.lineTo(px - 4.4 * u, py + 1.4 * u);
    ctx.lineTo(px + 2.0 * u, py + 1.4 * u);
    ctx.quadraticCurveTo(
      px + 3.4 * u,
      py + 1.2 * u,
      px + 3.2 * u,
      py - 1.0 * u
    );
    ctx.quadraticCurveTo(
      px + 2.4 * u,
      py - 0.4 * u,
      px + 1.6 * u,
      py - 0.2 * u
    );
    ctx.lineTo(px - 4.8 * u, py - 0.2 * u);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = GOLD;
    ctx.fillRect(px - 4.6 * u, py - 0.25 * u, 6.2 * u, 0.35 * u);

    // Runner.
    ctx.strokeStyle = GOLD;
    ctx.lineWidth = 0.35 * u;
    ctx.beginPath();
    ctx.moveTo(px - 4.6 * u, py + 2.3 * u);
    ctx.lineTo(px + 2.4 * u, py + 2.3 * u);
    ctx.quadraticCurveTo(
      px + 3.8 * u,
      py + 2.3 * u,
      px + 3.6 * u,
      py + 1.0 * u
    );
    ctx.moveTo(px - 3.2 * u, py + 1.4 * u);
    ctx.lineTo(px - 3.2 * u, py + 2.3 * u);
    ctx.moveTo(px + 1.0 * u, py + 1.4 * u);
    ctx.lineTo(px + 1.0 * u, py + 2.3 * u);
    ctx.stroke();

    // The next present waiting on the back, so a tap has something to let go.
    if (!present && alive) {
      drawPresent(
        ctx,
        s,
        x - 0.035,
        y + 0.006,
        0,
        BOXES[nextLook % BOXES.length],
        PRESENT * 0.6
      );
    }
    ctx.restore();
  }

  function drawLives(ctx, s) {
    for (let i = 0; i < LIVES; i++) {
      ctx.globalAlpha = i < lives ? 1 : 0.22;
      let size = 0.026;
      if (i === lifeFlashIndex && lifeFlash > 0) {
        size *= 1 + (lifeFlash / 50) * 0.7;
      }
      drawPresent(ctx, s, 0.045 + i * 0.045, 0.055, 0, BOXES[0], size);
    }
    ctx.globalAlpha = 1;

    if (streak >= 2 && alive) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
      ctx.font =
        "600 " +
        Math.round(s * 0.026) +
        "px -apple-system, Helvetica, Arial, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(
        streak + " in a row",
        0.045 * s + LIVES * 0.045 * s,
        0.057 * s
      );
    }
  }

  function draw() {
    let ctx = view.ctx;
    let s = Math.min(view.w, view.h);

    ctx.clearRect(0, 0, view.w, view.h);
    ctx.save();
    if (crash && crash.shake > 0) {
      let k = (crash.shake / 14) * 0.008 * s;
      ctx.translate(rand(-k, k), rand(-k, k));
    }
    drawSky(ctx, s);
    drawFar(ctx, s);
    drawGusts(ctx, s);

    for (let i = 0; i < houses.length; i++) {
      drawSmoke(ctx, s, houses[i]);
    }
    for (let i = 0; i < trees.length; i++) {
      drawTree(ctx, s, trees[i]);
    }
    for (let i = 0; i < houses.length; i++) {
      drawHouse(ctx, s, houses[i]);
    }

    // Snowy ground.
    ctx.fillStyle = SNOW;
    ctx.fillRect(0, GROUND_Y * s, s, (1 - GROUND_Y) * s);
    ctx.fillStyle = SNOW_SHADE;
    ctx.fillRect(0, GROUND_Y * s, s, 0.006 * s);

    for (let i = 0; i < tumbles.length; i++) {
      let t = tumbles[i];
      ctx.globalAlpha = Math.min(1, t.life / 20);
      drawPresent(ctx, s, t.x, t.y, t.rot, t.look, PRESENT);
    }
    ctx.globalAlpha = 1;

    if (present) {
      drawPresent(
        ctx,
        s,
        present.x,
        present.y,
        present.rot,
        present.look,
        PRESENT
      );
    }

    drawSleigh(ctx, s);

    for (let i = 0; i < sparks.length; i++) {
      let p = sparks[i];
      ctx.globalAlpha = Math.min(1, p.life / 20);
      ctx.fillStyle = p.color || (i % 3 === 0 ? "#ffffff" : GOLD);
      ctx.beginPath();
      ctx.arc(p.x * s, p.y * s, 0.0045 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Falling snow over everything.
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < flakes.length; i++) {
      let f = flakes[i];
      ctx.globalAlpha = 0.5 + f.r * 90;
      ctx.beginPath();
      ctx.arc(f.x * s, f.y * s, f.r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    for (let i = 0; i < popups.length; i++) {
      let p = popups[i];
      ctx.globalAlpha = Math.min(1, p.life / 16);
      ctx.fillStyle = p.color;
      ctx.font =
        "700 " +
        Math.round(s * 0.034) +
        "px -apple-system, Helvetica, Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.text, p.x * s, p.y * s);
    }
    ctx.globalAlpha = 1;

    drawLives(ctx, s);
    ctx.restore();
  }

  // Read-only, for the specs, same convention as the other games.
  window.BoxingDay = {
    state() {
      return {
        alive,
        score,
        lives,
        streak,
        bestStreak,
        wind,
        speed: speed(),
        present: present && { x: present.x, y: present.y },
        houses: houses.map(function (h) {
          return {
            lead: leadFor(h),
            chimneyX: chimneyX(h),
            chimneyTop: chimneyTop(h),
            chimneyWidth: h.chW,
            delivered: h.delivered,
            passed: h.passed,
            naughty: h.naughty,
          };
        }),
        config: {
          sleighX: SLEIGH_X,
          sleighY: SLEIGH_Y,
          gravity: GRAVITY,
          present: PRESENT,
        },
      };
    },
    // For the specs only: makes the next house to appear a naughty one. The
    // server judges every score on its own, so this gives a tampered client
    // nothing it did not already have.
    forceNaughtyNext() {
      forceNaughty = true;
    },
  };

  A.onTap(stage, drop);
  window.addEventListener("keydown", function (event) {
    if (
      event.key === " " ||
      event.key === "Enter" ||
      event.key === "ArrowDown"
    ) {
      event.preventDefault();
      drop();
    }
  });

  spawn();

  A.loop(
    function () {
      return STEP_MS;
    },
    step,
    draw
  );

  A.ready();
})();
