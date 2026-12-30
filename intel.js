// Optional story files hidden around the quay, one per chapter.
import * as THREE from 'three';
export const NOTES = [
  'Crew log: "The girl will pay. Keep the brother on the pier."', 'Theo, age ten, drew this map of the harbor. Mara kept it.',
  'Receipt for one boat engine, paid in cash.', 'Note: "Boss wants all three lights manned. No sleeping."',
  'Fuel order: 200 litres, red drum, rush delivery.', 'Drone manual. Someone circled "hovers before turning".',
  'Ledger page listing payments to the dock master.', 'A worker\'s letter home: "If you read this, send help."',
  'Flight plan: departure at dusk, no passengers but one.', 'Old photo: the boss as a young dock hand, smiling.'
];
const SPOTS = [[-40, 20], [46, 55], [-55, 45], [33, 12], [-12, 50], [56, 30], [-28, 56], [10, 34], [-58, 6], [22, 57]];
export function createIntel(scene) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(.45, .3, .08), new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xffc14d, emissiveIntensity: 2 }));
  scene.add(mesh);
  return {
    place(i) { mesh.position.set(SPOTS[i][0], .9, SPOTS[i][1]); mesh.visible = true; },
    update(t, pos) {
      mesh.rotation.y = t * 1.5;
      if (!mesh.visible || Math.hypot(pos.x - mesh.position.x, pos.z - mesh.position.z) > 2) return false;
      mesh.visible = false; return true;
    }
  };
}
