use base64::{engine::general_purpose::STANDARD, Engine};
use litesvm::LiteSVM;
use serde_json::{json, Value};
use solana_account::Account;
use solana_transaction::versioned::VersionedTransaction;
use std::io::Read;
fn main() {
    let mut s = String::new();
    std::io::stdin().read_to_string(&mut s).unwrap();
    let task: Value = serde_json::from_str(&s).unwrap();
    let tx: VersionedTransaction =
        wincode::deserialize(&STANDARD.decode(task["wire"].as_str().unwrap()).unwrap()).unwrap();
    let keys = tx.message.static_account_keys();
    let sig = tx.signatures[0];
    assert_eq!(sig.to_string(), task["signature"]);
    assert_eq!(keys.len(), task["accounts"].as_array().unwrap().len());
    let mut vm = LiteSVM::new()
        .with_sigverify(true)
        .with_blockhash_check(false);
    vm.warp_to_slot(task["slot"].as_u64().unwrap());
    let mut writes = vec![];
    for (i, key) in keys.iter().enumerate() {
        let row = &task["accounts"][i];
        assert_eq!(key.to_string(), row[0]);
        let write = tx.message.is_maybe_writable_with_reserved_addresses(
            i,
            None::<&std::collections::HashSet<solana_address::Address>>,
        );
        assert_eq!(write, row[1] == 1);
        if write {
            let lamports = row[2].as_str().unwrap().parse().unwrap();
            if lamports != 0 {
                vm.set_account(
                    *key,
                    Account {
                        lamports,
                        rent_epoch: u64::MAX,
                        ..Account::default()
                    },
                )
                .unwrap();
            }
            writes.push((i, *key));
        }
    }
    let checkpoint = vm.clone();
    let before = keys.iter().map(|k| vm.get_account(k)).collect::<Vec<_>>();
    let start = std::time::Instant::now();
    let meta = vm.send_transaction(tx.clone()).unwrap();
    let micros = start.elapsed().as_micros();
    assert_eq!(task["fee"], meta.fee);
    assert!(vm.get_transaction(&sig).is_some());
    let after = keys.iter().map(|k| vm.get_account(k)).collect::<Vec<_>>();
    for (i, key) in &writes {
        assert_eq!(
            vm.get_balance(key).unwrap_or(0).to_string(),
            task["accounts"][*i][3]
        );
    }
    vm = checkpoint;
    assert_eq!(
        before,
        keys.iter().map(|k| vm.get_account(k)).collect::<Vec<_>>()
    );
    assert!(vm.get_transaction(&sig).is_none());
    let again = vm.send_transaction(tx.clone()).unwrap();
    assert_eq!(again, meta);
    assert_eq!(
        after,
        keys.iter().map(|k| vm.get_account(k)).collect::<Vec<_>>()
    );
    println!(
        "{}",
        json!({"signature":sig.to_string(),"cu":meta.compute_units_consumed,"fee":meta.fee,"restored":true,"reexecuted":true,"micros":micros,"logs":meta.logs,"post":writes.iter().map(|(_,k)|vm.get_balance(k).unwrap_or(0).to_string()).collect::<Vec<_>>() })
    );
}
