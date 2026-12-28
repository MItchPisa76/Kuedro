// A piece in 3D: where it is, its flights, its answer when put down (`PieceView`).
import * as THREE from "../../vendor/three.module.min.js?v=3665cda79c";
import { ROTATIONS } from "../game.js?v=3665cda79c";
import { REACTIONS, reactionPose } from "../reactions.js?v=3665cda79c";
import { edgeBars, logoDecals, pieceEdges } from "../material.js?v=3665cda79c";
import { LOOK } from "./looks.js?v=3665cda79c";
import { settings } from "./settings.js?v=3665cda79c";
import { S, isLocked, placeKey, refused, unchecked } from "./current-game.js?v=3665cda79c";
import { stillMQ } from "./ui.js?v=3665cda79c";
import { camera, cellToWorld, scene, toScreen } from "./scene.js?v=3665cda79c";
import { party, partyTime } from "./party.js?v=3665cda79c";
import { LOGO_PIECE, pieceBevel, pieceColor, pieceGap, pieceGeometry, pieceMaterial } from "./piece-look.js?v=3665cda79c";
import { facePrint } from "./figure-print.js?v=3665cda79c";
import { state } from "./state.js?v=3665cda79c";
import { later } from "./links.js?v=3665cda79c";
export const rotQuat = ROTATIONS.map((m) => {
    const mat = new THREE.Matrix4().set(m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0, 0, 0, 0, 1);
    return new THREE.Quaternion().setFromRotationMatrix(mat);
});
const SEL_COLOR = 0x0a6cff; // the frame of the selected piece: no piece has this blue
/** How fast a piece goes where it should (share of the way left, per second): laid by the challenge,
 *  taken from the tray or sent back to it, moved on the board. */
const FLY = { lay: 5, take: 8, move: 14 };
const HELD_RATE = 40; // the same for a piece following the pointer: right behind it, only smoothed
/** A piece on the screen: its mesh and outline on the board, its tray picture, how it flies to its place. */
export class PieceView {
    piece;
    material;
    edgeMat;
    group;
    /** what is drawn, inside `group`: a reaction moves this one, so the piece's pose is never touched */
    body;
    mesh;
    edges;
    /** the thick frame that tells the selected piece (setting selFrame) */
    frame;
    /** the tray picture: shares geometry and material */
    thumb;
    thumbMesh;
    thumbRadius = 1;
    logos;
    /** its part of the print on the figure, and where the piece was when it was put on ("": none) */
    prints = [];
    printedAt = "";
    /** the print just appeared, shining */
    shine = null;
    /** the groove the geometry was built with */
    gap = 0;
    targetPos;
    targetQuat;
    /** at rest in the tray (its picture is drawn on its card): the next flight starts from there */
    inTray;
    /** seconds before the flight to its place starts (the challenge's pieces); in the tray until then */
    wait;
    /** how fast it goes where it should (FLY) */
    rate;
    /** the turns on their way, from the orientation `base`: played one by one round their own axes */
    swings = [];
    base = new THREE.Quaternion();
    /** how far the pointer pulls the piece from its cell while it is dragged (world) */
    slide = new THREE.Vector3();
    /** the party's hop, undone at the next frame */
    hopY = 0;
    partyColored = false;
    /** the answer to the check after it was put down, t seconds after its start (reactions.ts) */
    reaction = null;
    constructor(piece) {
        this.piece = piece;
        this.material = pieceMaterial(pieceColor(piece));
        this.edgeMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
        this.group = new THREE.Group();
        this.mesh = new THREE.Mesh(undefined, this.material);
        this.mesh.castShadow = this.mesh.receiveShadow = true;
        this.mesh.userData.view = this;
        this.edges = new THREE.LineSegments(undefined, this.edgeMat);
        this.frame = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: SEL_COLOR }));
        this.frame.visible = false;
        this.body = new THREE.Group();
        this.body.add(this.mesh, this.edges, this.frame);
        this.group.add(this.body);
        this.group.visible = false;
        scene.add(this.group);
        // thumbnail copy (shares geometry and material)
        this.thumb = new THREE.Group();
        this.thumbMesh = new THREE.Mesh(undefined, this.material);
        this.thumb.add(this.thumbMesh);
        this.logos = [];
        this.rebuild();
        this.targetPos = new THREE.Vector3();
        this.targetQuat = new THREE.Quaternion();
        this.inTray = true;
        this.wait = 0;
        this.rate = FLY.take;
    }
    /** At the next frames: in the tray for «delay» seconds, then a slower flight from its card to its place. */
    flyIn(delay) { this.inTray = true; this.wait = delay; this.rate = FLY.lay; }
    /** Thrown to its place by a visitor: a hop, its sign over it, and a slow flight. */
    toss(kind) { this.rate = FLY.lay; this.react(kind); }
    /** On its way: to its place on the board, or back to the tray. */
    get flying() { return this.piece.onBoard ? this.wait > 0 || this.rate !== FLY.move : !this.inTray; }
    /** Puts the piece on its card in the tray, as big as its picture there (from under the board when the tray is hidden). */
    leaveTray() {
        const from = later.trayPose(this);
        if (from) {
            this.group.position.copy(from.pos);
            this.group.quaternion.copy(from.quat);
            this.group.scale.setScalar(from.scale);
        }
        else {
            this.group.position.copy(this.targetPos).add(new THREE.Vector3(0, -S * 4, S * 3));
            this.group.quaternion.copy(this.targetQuat);
            this.group.scale.setScalar(1);
        }
        this.inTray = false;
    }
    /** One step nearer to a pose. */
    glide(dt, pos, quat, scale) {
        const k = 1 - Math.exp(-dt * this.rate);
        this.group.position.lerp(pos, k);
        this.group.quaternion.slerp(quat, k);
        this.group.scale.setScalar(THREE.MathUtils.lerp(this.group.scale.x, scale, k));
    }
    /**
     * Shows a turn of the piece: call it before turning the piece in the game. Going from one orientation to
     * the other the shortest way would turn round some other axis, or the wrong way, for a half turn or for
     * turns asked one after the other. held: the pointer turns it, setting `angle` until it lets go.
     */
    swing(axis, angle, held = false) {
        if (!this.swings.length)
            this.base.copy(rotQuat[this.piece.rot]);
        const s = { axis: new THREE.Vector3(axis[0], axis[1], axis[2]), angle, now: 0, held };
        this.swings.push(s);
        return s;
    }
    /** Turning because asked, not because held. */
    get swinging() { return this.swings.some((s) => !s.held); }
    /** The orientation to show now (into targetQuat): where the turns have got to, else the piece's own. */
    playSwings(dt) {
        const own = rotQuat[this.piece.rot], q = new THREE.Quaternion();
        const at = (angle) => this.swings.reduce((t, s) => t.premultiply(q.setFromAxisAngle(s.axis, angle(s))), this.base.clone());
        for (const s of this.swings)
            s.now += (s.angle - s.now) * (1 - Math.exp(-dt * (s.held ? HELD_RATE : FLY.move)));
        if (this.swings.length && !this.swings.some((s) => s.held)) {
            // done, or the piece was put otherwise meanwhile (a hint, undo): straight to its orientation
            const done = this.swings.every((s) => Math.abs(s.angle - s.now) < 0.002);
            if (done || at((s) => s.angle).angleTo(own) > 0.01)
                this.swings = [];
        }
        this.targetQuat.copy(this.swings.length ? at((s) => s.now) : own);
    }
    /** The piece answers the check: a solution is still there («good») or none is left («bad»). */
    react(kind) {
        this.endReaction();
        const mark = document.createElement("div");
        mark.className = `reaction reaction--${kind}`;
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = REACTIONS[kind].mark;
        document.body.appendChild(mark);
        this.reaction = { kind, t: 0, mark };
    }
    endReaction() {
        if (!this.reaction)
            return;
        this.reaction.mark.remove();
        this.reaction = null;
        this.body.position.set(0, 0, 0);
        this.body.quaternion.identity();
        this.body.scale.setScalar(1);
        this.setColor(pieceColor(this.piece));
    }
    /** One step of the reaction, over the pose of `group`; gives how much light it adds. */
    playReaction(dt) {
        if (!this.reaction)
            return 0;
        const { kind, mark } = this.reaction;
        const pose = reactionPose(kind, (this.reaction.t += dt), stillMQ.matches);
        if (!pose) {
            this.endReaction();
            return 0;
        }
        // up and tilting as seen on the screen, round the middle of the piece, in the axes of `group`
        const back = this.group.quaternion.clone().invert(), middle = this.thumbMesh.position.clone().negate();
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
        const toward = new THREE.Vector3(0, 0, 1).applyQuaternion(camera.quaternion).applyQuaternion(back);
        this.body.quaternion.setFromAxisAngle(toward, pose.tilt);
        this.body.scale.setScalar(pose.scale);
        this.body.position.copy(right.multiplyScalar(pose.side * S)).add(new THREE.Vector3(0, pose.lift * S, 0)).applyQuaternion(back)
            .add(middle).sub(middle.clone().multiplyScalar(pose.scale).applyQuaternion(this.body.quaternion));
        this.material.emissive.set(REACTIONS[kind].color);
        const at = toScreen(this.group.localToWorld(middle.clone()));
        mark.style.left = at.x + "px";
        mark.style.top = at.y + "px";
        return pose.glow * 0.55;
    }
    /** Taken off the board: it flies back to its card, then its picture takes over. */
    updateHome(dt) {
        this.wait = 0;
        this.endReaction();
        this.swings = [];
        this.slide.set(0, 0, 0);
        if (!this.inTray) {
            this.rate = FLY.take;
            // the plain look: no frame, no warning, no party
            this.frame.visible = this.edges.visible = false;
            this.material.emissiveIntensity = LOOK.emission;
            this.material.opacity = 1;
            this.material.depthWrite = true;
            if (this.partyColored) {
                this.partyColored = false;
                this.setColor(pieceColor(this.piece));
            }
            const to = later.trayPose(this);
            if (to)
                this.glide(dt, to.pos, to.quat, to.scale);
            // near enough on the screen (the pose is near the camera: its scale tells how small things are there)
            this.inTray = !to || this.group.position.distanceTo(to.pos) < S * 0.1 * to.scale;
        }
        this.group.visible = !this.inTray;
    }
    clearPrint() {
        this.shine?.stop();
        this.shine = null;
        this.printedAt = "";
        for (const m of this.prints) {
            m.removeFromParent();
            m.geometry.dispose();
        }
        this.prints = [];
    }
    /**
     * The part of the figure's print on the piece: while it rests in the figure where some solution still has it (the check
     * after it is put down, checkPutDown; when it cannot tell, it shows). It appears shining.
     */
    showPrint(dt) {
        if (!facePrint)
            return;
        if (this.shine && !this.shine.step(dt))
            this.shine = null;
        const p = this.piece;
        const rests = settings.facePrint && p.onBoard && p.state === "ok" && !this.swings.length
            && this.group.position.distanceTo(this.targetPos) < S * 0.1 && this.group.quaternion.angleTo(this.targetQuat) < 0.1;
        let at = rests && refused.get(p) !== placeKey(p) ? placeKey(p) + ":" + this.gap : "";
        if (at === this.printedAt)
            return;
        // it appears once the piece is let go and checked; one already there stays (only the groove changed)
        const again = !!at && this.printedAt.split(":")[0] === placeKey(p);
        if (at && !again && (p === state.selected || unchecked.has(p)))
            at = "";
        if (at === this.printedAt)
            return;
        this.clearPrint();
        this.printedAt = at;
        this.prints = at ? facePrint.on(p.worldCells(), p.pos, S, this.gap) : [];
        for (const m of this.prints) {
            m.quaternion.copy(rotQuat[p.rot]).invert();
            this.mesh.add(m);
        }
        if (this.prints.length && !again)
            this.shine = facePrint.shine(this.prints);
    }
    /** The square piece's own logo gives way to the print of the figure, on the board and in the tray. */
    showLogos() { for (const d of this.logos)
        d.visible = !(facePrint && settings.facePrint); }
    /** The groove this piece should have now: by what it is (laid by the challenge, held, put down). */
    gapKind() { return isLocked(this.piece) ? "start" : this.piece === state.selected ? "move" : "fixed"; }
    rebuild() {
        const p = this.piece;
        this.mesh.geometry?.dispose();
        this.edges.geometry?.dispose();
        this.gap = pieceGap(this.gapKind());
        const g = pieceGeometry(p.cells, p.pivot, this.gap, p.index + 1);
        this.mesh.geometry = g;
        this.thumbMesh.geometry = g;
        this.edges.geometry = pieceEdges(p.cells, p.pivot, S, this.gap);
        this.frame.geometry.dispose();
        this.frame.geometry = edgeBars(this.edges.geometry, S * 0.07);
        // the logo on the faces as they are now (the groove moves them in)
        for (const d of this.logos)
            d.removeFromParent();
        this.logos = [];
        if (p.name === LOGO_PIECE && !p.isJolly)
            for (const parent of [this.mesh, this.thumbMesh])
                for (const d of logoDecals(p.cells, p.pivot, S, this.gap)) {
                    parent.add(d);
                    this.logos.push(d);
                }
        this.showLogos();
        // centre the thumbnail on the piece's bounding box
        g.computeBoundingBox();
        const ctr = g.boundingBox.getCenter(new THREE.Vector3());
        this.thumbMesh.position.copy(ctr).multiplyScalar(-1);
        this.thumbRadius = g.boundingBox.getSize(new THREE.Vector3()).length() / 2;
        this.setColor(pieceColor(p));
    }
    setColor(c) {
        this.material.color.setRGB(c[0], c[1], c[2]);
        this.material.emissive.setRGB(c[0], c[1], c[2]);
    }
    update(dt, selected, solved) {
        const p = this.piece;
        this.material.userData.bevel.value = pieceBevel(p.onBoard && this.gapKind() === "fixed" ? "fixed" : "other");
        if (this.hopY) {
            this.group.position.y -= this.hopY;
            this.hopY = 0;
        } // the party's hop, undone before moving on
        if (!p.onBoard) {
            this.showPrint(dt);
            this.updateHome(dt);
            return;
        }
        if (Math.abs(pieceGap(this.gapKind()) - this.gap) > 1e-9)
            this.rebuild(); // held, put down or laid: its own groove
        if (this.wait > 0) {
            this.wait -= dt;
            this.group.visible = false;
            return;
        }
        this.group.visible = true;
        cellToWorld(p.pos, this.targetPos).add(this.slide);
        this.playSwings(dt);
        if (this.inTray)
            this.leaveTray();
        this.glide(dt, this.targetPos, this.targetQuat, 1);
        // in hand: right behind the pointer
        const hand = 1 - Math.exp(-dt * HELD_RATE);
        if (this.swings.length)
            this.group.quaternion.slerp(this.targetQuat, hand);
        if (this.slide.lengthSq() > 0)
            this.group.position.lerp(this.targetPos, hand);
        if (this.rate !== FLY.move && this.group.position.distanceTo(this.targetPos) < S * 0.02) {
            this.rate = FLY.move;
            this.group.scale.setScalar(1);
        }
        this.showPrint(dt);
        const bad = p.state === "outside" || p.state === "overlap";
        let em = LOOK.emission;
        if (selected)
            em += LOOK.selectBoost;
        // put down where no solution is left: it glows until the board changes
        const dead = state.deadPiece === p;
        if (dead)
            em += 0.35 + 0.3 * Math.sin(performance.now() / 140);
        if (solved)
            em += LOOK.solvedPulse * (1 + Math.sin(performance.now() / 180));
        if (selected || solved)
            this.endReaction(); // taken again, or the party
        this.partyLook();
        em += this.playReaction(dt);
        this.material.emissiveIntensity = em;
        this.material.opacity = bad ? 0.72 : 1;
        this.material.depthWrite = !bad;
        this.edgeMat.color.set(bad ? 0xff3b30 : dead ? 0xffd24a : 0xffffff);
        this.edgeMat.opacity = bad ? 0.95 : dead ? 0.6 + 0.4 * Math.sin(performance.now() / 140) : selected ? 0.9 : 0;
        this.edges.visible = this.edgeMat.opacity > 0;
        this.frame.visible = selected && settings.selFrame;
        if (this.frame.visible)
            this.edges.visible = false; // the frame is on the same lines
    }
    /** The surprise of the party (see «celebration»): a hop in a wave, or every colour of the rainbow. */
    partyLook() {
        const s = partyTime(), i = this.piece.index;
        if (s === null) {
            if (this.partyColored) {
                this.partyColored = false;
                this.setColor(pieceColor(this.piece));
            }
            return;
        }
        if (party.surprise === "hop") {
            const ph = s * 7 - i * 0.6;
            if (ph > 0 && ph < Math.PI * 4) {
                this.hopY = S * 0.9 * Math.abs(Math.sin(ph)) * (1 - ph / (Math.PI * 4));
                this.group.position.y += this.hopY;
            }
        }
        else if (party.surprise === "rainbow") {
            const c = new THREE.Color().setHSL((s * 0.35 + i / 13) % 1, 0.85, 0.55);
            this.material.color.copy(c);
            this.material.emissive.copy(c);
            this.partyColored = true;
        }
    }
}
