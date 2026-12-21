const test=require('node:test');
const assert=require('node:assert/strict');
const {replacementEstimate}=require('../src/economicForecast');
test('replacement estimates reflect current miner and hauler body limits',()=>{
 assert.deepEqual(replacementEstimate(900,'miner'),{cost:550,spawnTicks:18});
 assert.deepEqual(replacementEstimate(900,'hauler'),{cost:900,spawnTicks:54});
 assert.deepEqual(replacementEstimate(300,'miner'),{cost:250,spawnTicks:9});
 assert.deepEqual(replacementEstimate(300,'hauler'),{cost:300,spawnTicks:18});
 assert.deepEqual(replacementEstimate(50,'miner'),{cost:0,spawnTicks:0});
 assert.deepEqual(replacementEstimate(2000,'hauler'),{cost:1200,spawnTicks:72});
});
