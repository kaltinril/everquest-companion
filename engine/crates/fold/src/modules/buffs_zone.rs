//! What comes with you across a zone line, and whose it is.
//!
//! A row's disposition is stamped when the buff lands, and a summoned pet is only known as yours from
//! its first claim. So the claim restates the rows already on it, and the zone line asks
//! `PetEntities` about a pet that has not spoken yet (issue #50).
//!
//! A sibling `impl` because `buffs_instances.rs` sits over the factoring bar.

use crate::modules::buffs_entities::PetEntities;
use crate::modules::buffs_instances::BuffInstances;
use crate::modules::buffs_shapes::{instance_entity_key, BuffClass, Disposition};
use crate::modules::buffs_stats::SpellStats;

/// Zone: the player keeps self buffs, a SUMMONED pet follows and keeps its buffs, a CHARMED pet is
/// left behind, and so are hostile mobs. `Hostile` is also every name nothing vouches for, and one of
/// those may be a pet of yours that has not claimed you yet: it follows you like any other.
fn left_behind_on_zone(disp: Disposition, entity_key: &str, pets: &PetEntities) -> bool {
    match disp {
        Disposition::Zelf => false,
        Disposition::Summoned => false,
        Disposition::Charmed => true,
        Disposition::Hostile => !pets.may_be_yours(entity_key),
    }
}

impl BuffInstances {
    /// A new pet of yours claimed this name: what landed on it before it spoke was filed as on a
    /// hostile name (nothing said better), and is your pet's from here, so a zone line keeps it.
    pub fn file_as_summoned(&mut self, entity_key: &str) {
        let keys: Vec<String> = (self.active.iter().map(|(ik, _)| ik))
            .chain(self.open.iter().map(|(ik, _)| ik))
            .filter(|ik| instance_entity_key(ik) == entity_key)
            .map(str::to_string)
            .collect();
        for ik in keys {
            if let Some(open) = self.open.get_mut(&ik) {
                open.disp = Disposition::Summoned;
            }
            if let Some(active) = self.active.get_mut(&ik) {
                active.disposition = Some(Disposition::Summoned);
            }
        }
    }

    /// Zone: the player keeps self buffs, a SUMMONED pet follows and keeps its buffs, a CHARMED pet
    /// is left behind, and so are hostile mobs.
    pub fn on_zone(&mut self, stats: &SpellStats, pets: &mut PetEntities) {
        let dead: Vec<String> = self
            .open
            .iter()
            .filter(|(_, o)| left_behind_on_zone(o.disp, &o.entity_key, pets))
            .map(|(ik, _)| ik.to_string())
            .collect();
        for ik in dead {
            self.open.remove(&ik);
        }
        let dead: Vec<String> = self
            .active
            .iter()
            .filter(|(ik, a)| {
                let left = |disp| left_behind_on_zone(disp, instance_entity_key(ik), pets);
                a.cls == BuffClass::Debuff || a.disposition.is_some_and(left)
            })
            .map(|(ik, _)| ik.to_string())
            .collect();
        for ik in dead {
            self.active.remove(&ik);
        }
        pets.clear_on_zone();
        if let Some(p) = &self.pending {
            let disp =
                self.infer_cast_disposition(&p.key, p.emote_subject_key.as_deref(), stats, pets);
            if disp == Disposition::Charmed || disp == Disposition::Hostile {
                self.pending = None;
            }
        }
    }
}
