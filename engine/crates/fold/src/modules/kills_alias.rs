//! A raid target no log line names: one mob's death is also the target's kill, and [`super::kills`]
//! files both.
//!
//! Drolvarg Looters in Veeshan's Peak: five named drolvargs fight together, and the Scoundrel "is the
//! only mob you have to kill for the 'looters' in VP, the others despawn and the chest appears once
//! this one is dead" (owner, 2027-01-01). The other four prove nothing: three of the names also die
//! beside Commander Grimsnarl. The zone is part of the rule, as in [`super::kills_leaving`].

/// `(the mob as its death line spells it, the target, the zone)`.
const ALSO_COUNTS: [(&str, &str, &str); 1] =
    [("Drolvarg Scoundrel", "Drolvarg Looters", "Veeshan's Peak")];

/// The raid target the death of `name` also counts for, when `zone` (the last zone line's name) is its zone.
pub(super) fn also_counts_for(name: &str, zone: &str) -> Option<&'static str> {
    ALSO_COUNTS
        .iter()
        .find(|(mob, _, place)| mob.eq_ignore_ascii_case(name) && zone.starts_with(place))
        .map(|(_, target, _)| *target)
}

#[cfg(test)]
mod tests {
    use super::super::kills::KillsModule;
    use crate::event::Event;
    use crate::EqModule;
    use serde_json::{json, Value};

    const PEAK: &str = "Veeshan's Peak - Group 2 (Adaptive)";

    /// A zone line, then `(seconds, name, credited)` death lines: a credited one follows an experience line.
    fn fold(zone: &str, deaths: &[(i64, &str, bool)]) -> Value {
        let mut m = KillsModule::new();
        let mut lines =
            vec![json!({ "kind": "zone", "seq": 1, "ts": 0, "raw": "z", "zone": zone })];
        for (i, (s, name, credited)) in deaths.iter().enumerate() {
            let seq = 2 * i as i64 + 2;
            if *credited {
                lines.push(json!({ "kind": "expGain", "seq": seq, "ts": s * 1000, "raw": "x" }));
            }
            lines.push(json!({ "kind": "death", "seq": seq + 1, "ts": s * 1000, "raw": "d", "name": name, "bySelf": false, "killer": "Rykkerr" }));
        }
        for line in lines {
            m.on_event(&Event::from_json(&line.to_string()).expect("object"), false);
        }
        m.snapshot()["state"]["mobs"].clone()
    }

    /// The order and the gaps of a logged fight, with the pets that died first.
    const FIGHT: [(i64, &str, bool); 7] = [
        (3175, "Drolvarg Mender pet", false),
        (3175, "Drolvarg Shocktrooper pet", false),
        (3186, "Drolvarg Mender", false),
        (3195, "Drolvarg Brute", true),
        (3204, "Drolvarg Tracker", false),
        (3209, "Drolvarg Shocktrooper", true),
        (3213, "Drolvarg Scoundrel", true),
    ];

    #[test]
    fn all_five_down_is_one_credited_kill_at_the_instance_tier() {
        let mobs = fold(PEAK, &FIGHT);
        let looters = &mobs["drolvarg looters"];
        assert_eq!(looters["display"], "Drolvarg Looters");
        assert_eq!(looters["count"], 1);
        assert_eq!(
            looters["tiers"]["2"],
            json!({ "count": 1, "firstTs": 3_213_000, "lastTs": 3_213_000, "credited": 1, "lastCreditedTs": 3_213_000 })
        );
        assert_eq!(looters["zones"], json!({ PEAK: 1 }));
        // The five stay kills of their own.
        assert_eq!(mobs["drolvarg tracker"]["count"], 1);
        assert_eq!(mobs["drolvarg scoundrel"]["count"], 1);
    }

    #[test]
    fn the_scoundrel_alone_is_a_kill_credited_as_its_own_death_is() {
        let paid = fold(PEAK, &[(10, "Drolvarg Scoundrel", true)]);
        assert_eq!(paid["drolvarg looters"]["count"], 1);
        assert_eq!(paid["drolvarg looters"]["credited"], 1);
        // Another member's experience is not the Scoundrel's: this kill was only witnessed.
        let seen = fold(
            PEAK,
            &[
                (10, "Drolvarg Brute", true),
                (20, "Drolvarg Scoundrel", false),
            ],
        );
        assert_eq!(seen["drolvarg looters"]["count"], 1);
        assert_eq!(seen["drolvarg looters"]["credited"], 0);
    }

    #[test]
    fn grimsnarls_adds_the_other_four_and_a_pet_file_nothing() {
        let adds = [
            (2439, "Drolvarg Brute", true),
            (2474, "Drolvarg Mender", true),
            (2480, "Drolvarg Shocktrooper", true),
        ];
        assert!(fold(PEAK, &adds).get("drolvarg looters").is_none());
        assert!(
            fold(PEAK, &FIGHT[..6]).get("drolvarg looters").is_none(),
            "the Scoundrel still stands"
        );
        for pet in ["Drolvarg Scoundrel pet", "Drolvarg Scoundrel`s pet"] {
            let mobs = fold(PEAK, &[(10, pet, true)]);
            assert!(mobs.get("drolvarg looters").is_none(), "{pet}");
        }
        let both = fold(PEAK, &[adds.as_slice(), &FIGHT].concat());
        assert_eq!(both["drolvarg looters"]["count"], 1);
        assert_eq!(both["drolvarg looters"]["lastTs"], 3_213_000);
    }

    #[test]
    fn two_deaths_are_two_kills_and_another_zone_none() {
        let mut twice = FIGHT.to_vec();
        // No window: the second death a minute later is the next instance's.
        twice.push((3273, "Drolvarg Scoundrel", true));
        assert_eq!(fold(PEAK, &twice)["drolvarg looters"]["count"], 2);
        for zone in ["Karnor's Castle - Group", "The Skyfire Mountains", ""] {
            let mobs = fold(zone, &FIGHT);
            assert!(mobs.get("drolvarg looters").is_none(), "{zone}");
            assert_eq!(mobs["drolvarg scoundrel"]["count"], 1, "{zone}");
        }
    }
}
