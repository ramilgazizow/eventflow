import {describe,it,expect} from 'vitest';
import {parseEmailLink} from './email-link';

describe('email links',()=>{
 it('reads recovery token from a fragment without trusting redirect destinations',()=>{
  expect(parseEmailLink('#auth_action=recovery&token_hash=test-hash&redirect_to=https://other.example')).toEqual({type:'recovery',tokenHash:'test-hash',expired:false});
 });
 it('accepts confirmation separately from recovery',()=>{
  expect(parseEmailLink('#auth_action=email&token_hash=confirmation')?.type).toBe('email');
 });
 it('rejects other authentication actions',()=>{
  expect(parseEmailLink('#auth_action=invite&token_hash=test')).toBeNull();
  expect(parseEmailLink('#access_token=legacy')).toBeNull();
 });
 it('shows a recovery path for a missing or unusable token',()=>{
  expect(parseEmailLink('#auth_action=recovery')?.expired).toBe(true);
  expect(parseEmailLink('#auth_action=recovery&token_hash='+'a'.repeat(513))?.expired).toBe(true);
  expect(parseEmailLink('#error=access_denied&error_code=otp_expired')?.expired).toBe(true);
 });
});
