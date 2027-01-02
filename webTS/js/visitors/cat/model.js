// The cat's body in 3D (three.js), made of a few round shapes so that it is light on /webTS too. It looks toward +x,
// its paws on y = 0, about 1 tall: app/visitor.ts sizes and places it.
import * as THREE from "../../../vendor/three.module.min.js?v=9f06a56ec3";
const COLORS = { fur: 0x4a4d57, white: 0xf4efe6, eyes: 0x9be15d, dark: 0x15161a, pink: 0xf29ca3 };
export function createCat() {
    const mats = Object.fromEntries(Object.entries(COLORS).map(([k, color]) => [k, new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0 })]));
    const ball = new THREE.SphereGeometry(1, 14, 10), cone = new THREE.ConeGeometry(1, 1, 5), tube = new THREE.CylinderGeometry(1, 0.85, 1, 8);
    const add = (to, geo, mat, at, size) => {
        const m = new THREE.Mesh(geo, mats[mat]);
        m.position.set(...at);
        m.scale.set(...size);
        m.castShadow = m.receiveShadow = true;
        to.add(m);
        return m;
    };
    const joint = (to, at) => { const g = new THREE.Group(); g.position.set(...at); to.add(g); return g; };
    const group = new THREE.Group(), body = joint(group, [0, 0, 0]);
    add(body, ball, "fur", [0, 0.5, 0], [0.42, 0.21, 0.2]);
    add(body, ball, "white", [0.27, 0.46, 0], [0.17, 0.18, 0.15]);
    const head = joint(body, [0.42, 0.76, 0]);
    add(head, ball, "fur", [0, 0, 0], [0.22, 0.21, 0.24]);
    add(head, ball, "white", [0.17, -0.07, 0], [0.09, 0.075, 0.11]);
    add(head, ball, "pink", [0.255, -0.035, 0], [0.022, 0.02, 0.03]);
    const eyes = [], ears = [], mouth = add(head, ball, "dark", [0.2, -0.12, 0], [0.06, 0.06, 0.07]);
    for (const z of [-1, 1]) {
        ears.push(add(head, cone, "fur", [-0.02, 0.23, z * 0.14], [0.085, 0.19, 0.085]), add(head, cone, "pink", [0.03, 0.22, z * 0.14], [0.05, 0.13, 0.05]));
        for (const e of ears.slice(-2))
            e.rotation.x = z * 0.2;
        eyes.push(add(head, ball, "eyes", [0.175, 0.045, z * 0.1], [0.045, 0.052, 0.045]), add(head, ball, "dark", [0.212, 0.045, z * 0.105], [0.016, 0.042, 0.016]));
    }
    // legs from the hip: front left, front right, back left, back right
    const legs = [[0.26, -0.11], [0.26, 0.11], [-0.27, -0.11], [-0.27, 0.11]].map(([x, z]) => {
        const leg = joint(body, [x, 0.42, z]);
        add(leg, tube, "fur", [0, -0.19, 0], [0.065, 0.36, 0.065]);
        add(leg, ball, "white", [0.025, -0.37, 0], [0.085, 0.05, 0.07]);
        return leg;
    });
    const open = eyes.map((e) => e.scale.y), tail = [];
    for (let i = 0; i < 5; i++) {
        const g = joint(tail[i - 1] ?? body, i ? [-0.14, 0, 0] : [-0.38, 0.56, 0]);
        add(g, ball, i === 4 ? "white" : "fur", [-0.07, 0, 0], [0.1, 0.05, 0.05]);
        tail.push(g);
    }
    return {
        group,
        pose(p, time) {
            const swing = Math.sin(p.step * Math.PI * 2) * 0.75, air = Math.abs(p.pitch) > 0 ? 0.7 : 0;
            // the legs cross while it walks and stretch in a jump; the right front paw is the one that strikes
            legs.forEach((leg, i) => { leg.rotation.z = (i === 0 || i === 3 ? swing : -swing) + (i < 2 ? air : -air); });
            legs[1].rotation.z += p.paw * 1.9;
            // sitting to wash: the back down, the front up, a paw at the mouth
            const g = p.groom, lick = Math.sin(time * 9) * g;
            legs[0].rotation.z -= 0.5 * g;
            legs[1].rotation.z += (1.75 + 0.2 * lick) * g;
            for (const i of [2, 3])
                legs[i].rotation.z += 0.75 * g;
            // scratching: up on the back legs, the front paws one after the other
            const s = p.scratch, claw = Math.sin(time * 20) * 0.45;
            legs[0].rotation.z += (1.15 + claw) * s;
            legs[1].rotation.z += (1.15 - claw) * s;
            for (const i of [2, 3])
                legs[i].rotation.z -= 0.22 * s;
            // sniffing: the nose forward and down, in little pulls
            const nose = p.sniff, pull = Math.max(0, Math.sin(time * 14)) * nose;
            head.position.set(0.42 + 0.07 * nose + 0.025 * pull, 0.76 - 0.2 * nose - 0.04 * s, 0);
            // hissing: up on stiff legs and trembling, the ears flat, the mouth open, the tail up and thick
            const h = p.hiss;
            for (const e of ears)
                e.rotation.z = 1.1 * h;
            mouth.scale.set(0.06 * h + 0.001, 0.075 * h + 0.001, 0.07 * h + 0.001);
            legs.forEach((leg, i) => { leg.rotation.z += (i < 2 ? 0.22 : -0.22) * h; });
            body.position.x = (-0.06 + 0.012 * Math.sin(time * 45)) * h;
            body.position.y = Math.abs(Math.sin(p.step * Math.PI * 2)) * 0.05 - 0.05 * g - 0.27 * p.rest;
            // napping: down on its folded legs, the eyes shut, breathing
            legs.forEach((leg, i) => { leg.rotation.z += (i < 2 ? 1.35 : -1.35) * p.rest; });
            eyes.forEach((e, i) => { e.scale.y = open[i] * (1 - 0.9 * p.rest); });
            body.rotation.z = p.pitch + 0.5 * g + 0.22 * s;
            body.scale.set(1 + 0.08 * p.crouch, 1 - 0.22 * p.crouch + 0.02 * p.rest * Math.sin(time * 2) + 0.16 * h, 1 + 0.1 * h);
            head.rotation.set(0, -0.5 * p.turn, -p.pitch * 0.5 + 0.12 * p.paw - (0.75 + 0.14 * Math.sin(time * 9)) * g - 0.25 * p.rest - (0.4 + 0.12 * pull) * nose - 0.35 * s - 0.2 * h);
            tail.forEach((g, i) => g.rotation.set(0, Math.sin(time * 5 - i * 0.7) * 0.22 * (1 - 0.7 * p.rest) * (1 - 0.8 * h), i ? -0.28 * (1 - h) : -0.55 - 0.95 * h));
            tail.forEach((g) => g.scale.set(1, 1 + 0.15 * h, 1 + 0.15 * h)); // each joint is in the one before: thicker and thicker
        },
    };
}
