set -eu
export PATH="$PWD/node_modules/.bin:$PATH"
mkdir -p artifacts
circom2 circuit.circom --r1cs --wasm -o artifacts
cd artifacts
snarkjs powersoftau new bn128 12 start.ptau
snarkjs powersoftau contribute start.ptau next.ptau -e="$(openssl rand -hex 56)"
snarkjs powersoftau prepare phase2 next.ptau ready.ptau
snarkjs groth16 setup circuit.r1cs ready.ptau initial.zkey
snarkjs zkey contribute initial.zkey epoch.zkey -e="$(openssl rand -hex 56)"
snarkjs zkey verify circuit.r1cs ready.ptau epoch.zkey
snarkjs zkey export verificationkey epoch.zkey vk.json
