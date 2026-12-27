import { initialsOf } from '../engine/render/avatar';
import type { Participant } from '../model/types';
import { useProject } from './context';

export function AvatarImage({ person }: { person: Pick<Participant, 'name' | 'avatar'> }) {
  const project = useProject();
  const asset = person.avatar ? project.assets[person.avatar] : undefined;
  return <span className="avatar" aria-hidden="true">{asset ? <img src={asset.dataUrl} alt="" /> : initialsOf(person.name) || '?'}</span>;
}
