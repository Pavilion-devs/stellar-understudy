use super::*;
use soroban_sdk::{
    testutils::{Address as _, Events, Ledger},
    Env,
};

fn setup() -> (Env, GuestbookClient<'static>) {
    let env = Env::default();
    let client = GuestbookClient::new(&env, &env.register(Guestbook, ()));
    (env, client)
}

#[test]
fn starts_empty() {
    let (_env, book) = setup();
    assert_eq!(book.count(), 0);
    assert_eq!(book.latest(&5).len(), 0);
}

#[test]
fn records_a_message_and_emits_an_event() {
    let (env, book) = setup();
    env.mock_all_auths();
    env.ledger().set_sequence_number(42);
    let visitor = Address::generate(&env);
    let message = String::from_str(&env, "hello");

    assert_eq!(book.sign(&visitor, &message), 1);
    assert_eq!(env.events().all().events().len(), 1);
    assert_eq!(env.auths()[0].0, visitor);

    assert_eq!(book.count(), 1);
    assert_eq!(
        book.latest(&1).get_unchecked(0),
        Entry {
            visitor,
            message,
            ledger: 42
        }
    );
}

#[test]
#[should_panic(expected = "Error(Auth, InvalidAction)")]
fn refuses_a_message_the_visitor_did_not_authorize() {
    let (env, book) = setup();
    book.sign(&Address::generate(&env), &String::from_str(&env, "forged"));
}

#[test]
fn refuses_empty_and_oversized_messages() {
    let (env, book) = setup();
    env.mock_all_auths();
    let visitor = Address::generate(&env);
    let at_limit = String::from_bytes(&env, &[b'a'; MAX_MESSAGE_BYTES as usize]);
    let too_long = String::from_bytes(&env, &[b'a'; MAX_MESSAGE_BYTES as usize + 1]);

    assert_eq!(
        book.try_sign(&visitor, &String::from_str(&env, "")),
        Err(Ok(Error::EmptyMessage))
    );
    assert_eq!(
        book.try_sign(&visitor, &too_long),
        Err(Ok(Error::MessageTooLong))
    );
    assert_eq!(book.count(), 0);
    assert_eq!(book.sign(&visitor, &at_limit), 1);
}

#[test]
fn signing_again_replaces_the_page_and_moves_it_to_the_top() {
    let (env, book) = setup();
    env.mock_all_auths();
    let (ann, ben) = (Address::generate(&env), Address::generate(&env));
    book.sign(&ann, &String::from_str(&env, "first"));
    book.sign(&ben, &String::from_str(&env, "hi"));
    assert_eq!(book.sign(&ann, &String::from_str(&env, "second")), 3);

    let entries = book.latest(&10);
    assert_eq!(entries.len(), 2);
    assert_eq!(entries.get_unchecked(0).visitor, ann);
    assert_eq!(
        entries.get_unchecked(0).message,
        String::from_str(&env, "second")
    );
    assert_eq!(entries.get_unchecked(1).visitor, ben);
}

#[test]
fn remembers_only_the_most_recent_visitors() {
    let (env, book) = setup();
    env.mock_all_auths();
    for n in 0..(MAX_RECENT as u8 + 5) {
        let message = String::from_bytes(&env, &[b'a' + n]);
        book.sign(&Address::generate(&env), &message);
    }

    assert_eq!(book.count(), MAX_RECENT + 5);
    let two = book.latest(&2);
    assert_eq!(two.len(), 2);
    assert_eq!(two.get_unchecked(0).message, String::from_str(&env, "y"));
    assert_eq!(two.get_unchecked(1).message, String::from_str(&env, "x"));
    assert_eq!(book.latest(&1_000).len(), MAX_RECENT);
}
