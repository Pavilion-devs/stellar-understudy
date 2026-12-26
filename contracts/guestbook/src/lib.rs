//! A public guestbook. Each visitor has one page, and can rewrite it whenever they like.
//!
//! It is the smallest contract that gives a web app everything worth testing in
//! a wallet flow: a signature, a state change, an event and a read-back.
//!
//! Any number of people can sign at the same moment. A transaction must declare
//! which entries it will touch, and how many bytes it will write, before it runs.
//! So pages are stored per visitor rather than by number, and the shared list of
//! recent visitors starts full of blanks so that its size never changes.
#![no_std]

use soroban_sdk::{
    contract, contracterror, contractevent, contractimpl, contracttype, Address, Env, String, Vec,
};

/// Longest message accepted, in bytes.
pub const MAX_MESSAGE_BYTES: u32 = 140;
/// How many recent visitors the book remembers, and the most `latest` returns.
pub const MAX_RECENT: u32 = 20;

/// The address of the all-zero key, which nobody can sign for.
const BLANK: &str = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

const LEDGERS_PER_DAY: u32 = 17_280;
const EXTEND_BELOW: u32 = 7 * LEDGERS_PER_DAY;
const EXTEND_TO: u32 = 30 * LEDGERS_PER_DAY;

#[contracttype]
#[derive(Clone, Debug, PartialEq)]
pub struct Entry {
    pub visitor: Address,
    pub message: String,
    pub ledger: u32,
}

#[contracttype]
enum Key {
    /// How many times the book has been signed.
    Count,
    /// The most recent visitors, oldest first. Always `MAX_RECENT` long.
    Recent,
    /// A visitor's page.
    Entry(Address),
}

#[contracterror]
#[derive(Clone, Copy, Debug, PartialEq)]
#[repr(u32)]
pub enum Error {
    EmptyMessage = 1,
    MessageTooLong = 2,
}

#[contractevent]
pub struct Signed {
    #[topic]
    pub visitor: Address,
    pub message: String,
}

#[contract]
pub struct Guestbook;

#[contractimpl]
impl Guestbook {
    pub fn __constructor(env: Env) {
        let blank = Address::from_str(&env, BLANK);
        let mut recent = Vec::new(&env);
        for _ in 0..MAX_RECENT {
            recent.push_back(blank.clone());
        }
        env.storage().instance().set(&Key::Recent, &recent);
        env.storage().instance().set(&Key::Count, &0u32);
    }

    /// Write a message on the visitor's page, replacing any earlier one. The
    /// visitor must authorize it. Returns how many times the book has been signed.
    pub fn sign(env: Env, visitor: Address, message: String) -> Result<u32, Error> {
        visitor.require_auth();
        if message.is_empty() {
            return Err(Error::EmptyMessage);
        }
        if message.len() > MAX_MESSAGE_BYTES {
            return Err(Error::MessageTooLong);
        }

        let key = Key::Entry(visitor.clone());
        let entry = Entry {
            visitor: visitor.clone(),
            message: message.clone(),
            ledger: env.ledger().sequence(),
        };
        env.storage().persistent().set(&key, &entry);
        env.storage()
            .persistent()
            .extend_ttl(&key, EXTEND_BELOW, EXTEND_TO);

        let mut recent = Self::recent(&env);
        let leaving = recent.first_index_of(&visitor).unwrap_or(0);
        recent.remove(leaving);
        recent.push_back(visitor.clone());
        let count = Self::count(env.clone()) + 1;
        env.storage().instance().set(&Key::Recent, &recent);
        env.storage().instance().set(&Key::Count, &count);
        env.storage().instance().extend_ttl(EXTEND_BELOW, EXTEND_TO);

        Signed { visitor, message }.publish(&env);
        Ok(count)
    }

    /// How many times the book has been signed.
    pub fn count(env: Env) -> u32 {
        env.storage().instance().get(&Key::Count).unwrap()
    }

    /// The most recently signed pages, newest first, at most `limit` (capped at 20).
    pub fn latest(env: Env, limit: u32) -> Vec<Entry> {
        let mut entries = Vec::new(&env);
        for visitor in Self::recent(&env).iter().rev().take(limit as usize) {
            // Blanks have no page, so they are skipped here.
            if let Some(entry) = env.storage().persistent().get(&Key::Entry(visitor)) {
                entries.push_back(entry);
            }
        }
        entries
    }

    fn recent(env: &Env) -> Vec<Address> {
        env.storage().instance().get(&Key::Recent).unwrap()
    }
}

#[cfg(test)]
mod test;
