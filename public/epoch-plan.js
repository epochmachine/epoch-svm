function epochPlan(web3) {
  const {
    PublicKey: P,
    SystemProgram: S,
    Transaction,
    TransactionInstruction,
  } = web3;
  const pk = (x) => new P(x),
    mint = pk("jKWEfMXTr4qiahvgk269nd9TiJajgYoPyBPpEFftime"),
    lock = pk("D6WPXTtyZqDdcDASCYTQzE5ZJaURjhhvtnf4udKWg5xW"),
    token = pk("TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"),
    ata = pk("ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL"),
    sys = S.programId,
    ray = pk("LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj"),
    sol = pk("So11111111111111111111111111111111111111112"),
    pool = pk("ATRsWdR1c4MvMSkyu82eFiYmyJY7qopoWzmTABE9VUHE"),
    platform = pk("FhAHPfqGAZGwyLcMkFt3tFPnLKBJsoph6dbZRGq4znms"),
    creator = pk("7mBZqwd3ShVN7LPFuKuxfVafAkVM5iJDJafXBr5wv27N");
  const bytes = (s) => new TextEncoder().encode(s),
    pda = (program, ...args) =>
      P.findProgramAddressSync(
        args.map((a) => (typeof a === "string" ? bytes(a) : a.toBytes())),
        program,
      )[0],
    account = (w) => pda(ata, w, token, mint),
    state = (w) => pda(lock, "epoch", w),
    marker = pda(lock, "batch-v1");
  function u(n) {
    let v = new Uint8Array(8);
    new DataView(v.buffer).setBigUint64(0, BigInt(n), true);
    return [...v];
  }
  const ix = (programId, keys, data) =>
    new TransactionInstruction({
      programId,
      keys: keys.map(([pubkey, isWritable = false, isSigner = false]) => ({
        pubkey: pk(pubkey),
        isWritable,
        isSigner,
      })),
      data: Uint8Array.from(data),
    });
  function create(w, owner) {
    return ix(
      ata,
      [
        [w, true, true],
        [account(owner), true],
        [owner],
        [mint],
        [sys],
        [token],
      ],
      [1],
    );
  }
  function stake(w, op, n) {
    const a = state(w),
      tx = new Transaction();
    if (op === 0) tx.add(create(w, a));
    if (op === 2) tx.add(create(w, w));
    return tx.add(
      ix(
        lock,
        [
          [w, true, true],
          [a, true],
          [account(a), true],
          [account(w), true],
          [token],
          [sys],
        ],
        [op, ...u(n)],
      ),
    );
  }
  function split(order, price, treasury) {
    if (
      !Number.isSafeInteger(price) ||
      price < 10000 ||
      price > 1e9 ||
      price % 10 ||
      !P.isOnCurve(pk(treasury).toBytes()) ||
      !order.shares.length ||
      order.shares.length > 2 ||
      !order.shares.every(
        (s) =>
          Number.isSafeInteger(s.tasks) &&
          s.tasks > 0 &&
          P.isOnCurve(pk(s.wallet).toBytes()),
      )
    )
      throw Error("Invalid payout terms");
    const tasks = order.shares.reduce((n, s) => n + s.tasks, 0);
    let paid = 0;
    return [
      ...order.shares.map(({ wallet, tasks: t }, i) => {
        let amount =
          i === order.shares.length - 1
            ? price * 0.3 - paid
            : Math.floor((price * 3 * t) / (10 * tasks));
        paid += amount;
        return [wallet, amount];
      }),
      [treasury, price / 5],
    ];
  }
  function payment(w, { temp, rent, price, treasury, order, burn }) {
    if (
      !/^[a-f0-9]{64}$/.test(order.digest) ||
      !Number.isSafeInteger(rent) ||
      rent < 1 ||
      rent > 5000000 ||
      !Number.isSafeInteger(burn) ||
      burn < 1
    )
      throw Error("Invalid batch");
    const tmp = pk(temp),
      dest = account(w),
      tx = new Transaction();
    tx.add(
      create(w, w),
      S.createAccount({
        fromPubkey: w,
        newAccountPubkey: tmp,
        space: 165,
        lamports: rent + price / 2,
        programId: token,
      }),
      ix(token, [[tmp, true], [sol]], [18, ...w.toBytes()]),
      ix(
        ray,
        [
          [w, true, true],
          [pda(ray, "vault_auth_seed")],
          ["6s1xP3hpbAfFoNtUNF8mfHsjr2Bd97JxFJRWLbL6aHuX"],
          [platform],
          [pool, true],
          [dest, true],
          [tmp, true],
          ["AF6AtJHnsJYCqDdoGPzbvk1sVt2nkh9VHXjLoWqjpZFg", true],
          ["DgWeRiGEPG3WYiktciK1AGCtN3LBgFwxxD7rxa69iyQQ", true],
          [mint, true],
          [sol],
          [token],
          [token],
          [pda(ray, "__event_authority")],
          [ray],
          [sys],
          [pda(ray, platform, sol), true],
          [pda(ray, creator, sol), true],
        ],
        [
          250,
          234,
          13,
          123,
          213,
          156,
          19,
          236,
          ...u(price / 2),
          ...u(burn),
          ...u(0),
        ],
      ),
      ix(
        token,
        [
          [dest, true],
          [mint, true],
          [w, false, true],
        ],
        [15, ...u(burn), 6],
      ),
      ix(
        token,
        [
          [tmp, true],
          [w, true],
          [w, false, true],
        ],
        [9],
      ),
    );
    for (let [to, lamports] of split(order, price, treasury)) {
      if (pk(to).equals(w))
        throw Error("Choose a buyer separate from the recipients");
      tx.add(S.transfer({ fromPubkey: w, toPubkey: pk(to), lamports }));
    }
    return tx.add(
      ix(
        sys,
        [
          [w, true, true],
          [marker, true],
        ],
        [2, 0, 0, 0, ...u(0)],
      ),
      ix(
        pk("MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"),
        [],
        bytes("epoch/v1/" + order.digest),
      ),
    );
  }
  return { mint, lock, marker, account, state, stake, split, payment, pool };
}
if (typeof module !== "undefined") module.exports = epochPlan;
