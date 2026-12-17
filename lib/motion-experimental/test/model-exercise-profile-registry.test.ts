import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EXERCISES} from '../src/exercises/index.ts';
import {EXERCISE_MEASUREMENT_PROFILES} from '../src/models/exercise-profiles.ts';
test('exercise research registry matches every real exercise definition',()=>{
 assert.deepEqual(EXERCISE_MEASUREMENT_PROFILES.map(p=>p.id).sort(),EXERCISES.map(e=>e.id).sort());
});
