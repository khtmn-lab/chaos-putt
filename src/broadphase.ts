// Welche Körper kann der Ball gerade berühren? cannon rechnet sonst auch lange Bahnstücke genau durch, von denen
// der Ball noch weit weg ist. Am Ergebnis ändert sich nichts.
import * as CANNON from 'cannon-es';

/** Etwas Luft um den Ball */
const MARGIN = 0.02;

/** Hülle eines Körpers und wo er stand, als sie berechnet wurde */
interface Hull {
  at: CANNON.Vec3;
  turn: CANNON.Quaternion;
}

export class BallBroadphase extends CANNON.Broadphase {
  private hulls = new WeakMap<CANNON.Body, Hull>();

  constructor(
    private ball: CANNON.Body,
    private radius: number,
  ) {
    super();
  }

  /** Stoßen kann immer nur der Ball. Reihenfolge der Paare wie bei cannon */
  collisionPairs(world: CANNON.World, a: CANNON.Body[], b: CANNON.Body[]) {
    const { ball } = this;
    const p = ball.position, r = this.radius + MARGIN;
    for (const body of world.bodies) {
      if (body === ball || !this.needBroadphaseCollision(body, ball)) continue;
      const reach = body.boundingRadius + ball.boundingRadius;
      if (p.distanceSquared(body.position) >= reach * reach) continue;
      const { lowerBound: lo, upperBound: hi } = this.boxOf(body);
      if (p.x < lo.x - r || p.x > hi.x + r || p.y < lo.y - r || p.y > hi.y + r || p.z < lo.z - r || p.z > hi.z + r) continue;
      a.push(body);
      b.push(ball);
    }
  }

  /** cannon merkt nicht, wenn jemand position oder quaternion von Hand setzt */
  private boxOf(body: CANNON.Body): CANNON.AABB {
    const { x, y, z } = body.position, q = body.quaternion;
    const old = this.hulls.get(body);
    if (!old) this.hulls.set(body, { at: body.position.clone(), turn: q.clone() });
    else if (old.at.x === x && old.at.y === y && old.at.z === z && old.turn.x === q.x && old.turn.y === q.y && old.turn.z === q.z && old.turn.w === q.w) return body.aabb;
    else {
      old.at.copy(body.position);
      old.turn.copy(q);
    }
    body.updateAABB();
    return body.aabb;
  }
}
