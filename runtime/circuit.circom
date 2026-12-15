pragma circom 2.1.6;
include "node_modules/circomlib/circuits/poseidon.circom";
include "node_modules/circomlib/circuits/bitify.circom";
template Epoch(){
 signal input start;
 signal input nonce;
 signal input code[28];
 signal output inputCommit;
 signal output outputCommit;
 signal output lowBit;
 component first = Poseidon(2);
 component last = Poseidon(2);
 first.inputs[0] <== start;
 first.inputs[1] <== nonce;
 inputCommit <== first.out;
 component initial=Num2Bits(8);
 initial.in <== start;
 component program[28];
 signal state[29][8];
 signal checks[28][8];
 signal on[28][9];
 signal flip[28][8];
 for(var j=0;j<8;j++){state[0][j] <== initial.out[j];}
 for(var i=0;i<28;i++){
  program[i]=Num2Bits(16);
  program[i].in <== code[i];
  on[i][0] <== 1;
  var sum=0;
  var count=0;
  for(var j=0;j<8;j++){
    sum+=program[i].out[j];
    count+=program[i].out[j+8];
    program[i].out[j]*program[i].out[j+8] === 0;
    checks[i][j] <== 1-program[i].out[j+8]*(1-state[i][j]);
    on[i][j+1] <== on[i][j]*checks[i][j];
  }
  sum*(sum-1)===0;
  (1-sum)*count===0;
  for(var j=0;j<8;j++){
   flip[i][j] <== on[i][8]*program[i].out[j];
   state[i+1][j] <== state[i][j]+flip[i][j]-2*flip[i][j]*state[i][j];
  }
 }
 var end=0;
 for(var j=0;j<8;j++){end+=state[28][j]*(1<<j);}
 last.inputs[0] <== end;
 last.inputs[1] <== nonce;
 outputCommit <== last.out;
 lowBit <== state[28][0];
}
component main {public [code]} = Epoch();
