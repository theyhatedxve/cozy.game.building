import { Group } from 'three';
import type { CharacterAppearance } from '../state/character';
import type { CharacterMaterials } from './materials';

export function addHead(body: Group, { part }: CharacterMaterials, appearance: CharacterAppearance) {
  const { gender = 'female', hairStyle, accessory } = appearance;
  const head = new Group();
  head.position.y = 0.73;
  head.add(part(gender));
  const hair = part(accessory === 'beanie' || accessory === 'cap' ? 'tucked' : hairStyle);
  head.add(hair);
  if (accessory === 'scarf') {
    const scarf = part('scarf');
    scarf.scale.set(gender === 'male' ? 1.04 : 0.94, 1.05, 0.94);
    body.add(scarf);
  } else if (accessory !== 'none') {
    const item = part(accessory);
    if (accessory === 'headphones' && hairStyle === 'curls') item.scale.x = 1.07;
    head.add(item);
  }
  // One frame keeps the hairline, glasses and headphones aligned to the face.
  head.scale.set(gender === 'male' ? 0.728 : 0.745, 0.799, 0.77);
  body.add(head);
  return head;
}
