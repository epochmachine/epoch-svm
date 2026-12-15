use base64::{engine::general_purpose::STANDARD, Engine};
use litesvm::LiteSVM;
use solana_account::Account;
use solana_clock::Clock;
use solana_transaction::versioned::VersionedTransaction;
use std::io::Read;
fn main() {
    let mut input = String::new();
    std::io::stdin().read_to_string(&mut input).unwrap();
    let v: serde_json::Value = serde_json::from_str(&input).unwrap();
    let mut vm = LiteSVM::new().with_blockhash_check(false);
    vm.add_program(
        v["id"]
            .as_str()
            .unwrap()
            .parse::<solana_address::Address>()
            .unwrap(),
        &std::fs::read("lock/target/deploy/epoch_lock.so").unwrap(),
    )
    .unwrap();
    vm.airdrop(
        &v["w"]
            .as_str()
            .unwrap()
            .parse::<solana_address::Address>()
            .unwrap(),
        1_000_000_000,
    )
    .unwrap();
    vm.set_account(
        v["user"]
            .as_str()
            .unwrap()
            .parse::<solana_address::Address>()
            .unwrap(),
        Account {
            lamports: 3000000,
            owner: v["token"]
                .as_str()
                .unwrap()
                .parse::<solana_address::Address>()
                .unwrap(),
            data: STANDARD.decode(v["account"].as_str().unwrap()).unwrap(),
            ..Default::default()
        },
    )
    .unwrap();
    let mut mint = vec![0u8; 82];
    mint[44] = 6;
    mint[45] = 1;
    vm.set_account(
        "jKWEfMXTr4qiahvgk269nd9TiJajgYoPyBPpEFftime"
            .parse()
            .unwrap(),
        Account {
            lamports: 3000000,
            owner: v["token"].as_str().unwrap().parse().unwrap(),
            data: mint,
            ..Default::default()
        },
    )
    .unwrap();
    for row in v["rows"].as_array().unwrap() {
        let tx: VersionedTransaction =
            wincode::deserialize(&STANDARD.decode(row[0].as_str().unwrap()).unwrap()).unwrap();
        let mut c = vm.get_sysvar::<Clock>();
        c.unix_timestamp = row[1].as_i64().unwrap();
        vm.set_sysvar(&c);
        let result = vm.send_transaction(tx);
        assert_eq!(result.is_ok(), row[2].as_bool().unwrap(), "{:?}", result);
    }
    println!("Lifecycle passed")
}
