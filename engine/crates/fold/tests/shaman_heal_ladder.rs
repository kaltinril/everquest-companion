//! Every rung of the shaman's heal-over-time ladder draws its buff bar and clears it at the wear-off
//! (fork issue #66 by amarrical: Sloth's Healing never showed in the buff list, Slug's Healing did).
//! The sentences are the game's own (`spells_us_str.txt` of 2026-12-14); the wiki states none for the
//! sloth and an older wording for the tortoise. `active_buffs` is what the Buffs tab and its overlay draw.
use eqlog::event::Ev;
use eqlog::{Clock, Parser, Tz};
use fold::event::Event;
use fold::modules::buffs::{shared_core, BuffsModule};
use fold::modules::buffs_shapes::{spell_key, BuffClass};
use fold::modules::buffs_view::ActiveBuff;
use fold::spell_facts::SpellFacts;
use fold::EqModule;

/// The name a cast line prints, and the animal in its sentences.
const LADDER: [(&str, &str); 4] = [
    ("Snails Healing", "snail"),
    ("Tortoises Healing", "tortoise"),
    ("Slugs Healing", "slug"),
    ("Sloths Healing", "sloth"),
];

/// The rows drawn after these sentences, each at its second of one minute.
fn rows_after(lines: &[(u32, String)]) -> Vec<ActiveBuff> {
    let facts = SpellFacts::project(&eqlog::spelldb::shared());
    let mut module = BuffsModule::new(facts.clone(), shared_core(facts));
    let parser = Parser::new(
        Clock::new(Tz::get("America/Los_Angeles").unwrap()),
        Some(eqlog::spelldb::shared()),
        Some("Thornvale".to_string()),
    );
    for (seq, (second, sentence)) in lines.iter().enumerate() {
        let raw = format!("[Wed Dec 30 18:01:{second:02} 2026] {sentence}");
        let mut ev = Ev::new();
        if parser.parse_event(&raw, seq as i64, &mut ev) {
            module.on_event(&Event::from_json(ev.finish()).unwrap(), false);
        }
    }
    module.active_buffs()
}

/// One buff row, of this spell, with time on its bar.
fn assert_bar(rows: &[ActiveBuff], spell: &str) {
    let [row] = rows else {
        panic!("{spell}: {} rows", rows.len());
    };
    assert_eq!(spell_key(&row.spell), spell_key(spell));
    assert!(row.cls == BuffClass::Buff, "{spell}: {row:?}");
    assert!(
        row.overlay_duration_ms.is_some_and(|d| d > 0),
        "{spell}: {row:?}"
    );
}

#[test]
fn a_rung_cast_on_yourself_draws_a_bar_until_it_wears_off() {
    for (spell, animal) in LADDER {
        let mut lines = vec![
            (0, format!("You begin casting {spell}.")),
            (6, format!("You begin to feel healed by the {animal}.")),
        ];
        assert_bar(&rows_after(&lines), spell);
        lines.push((30, format!("You feel the {animal} spirit depart.")));
        assert!(rows_after(&lines).is_empty(), "{spell} stays after its end");
    }
}

#[test]
fn a_rung_cast_on_a_group_mate_draws_a_bar_on_them() {
    for (spell, animal) in LADDER {
        let rows = rows_after(&[
            (0, format!("You begin casting {spell} II.")),
            (
                6,
                format!("Orrinth is healed by the spirit of the {animal}."),
            ),
        ]);
        assert_bar(&rows, spell);
        assert_eq!(rows[0].target.as_deref(), Some("Orrinth"), "{spell}");
    }
}
