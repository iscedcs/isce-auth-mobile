/**
 * The new screens are the default since the owner tried them on 11 Dec.
 * Today's stay as the way back: SIGN_IN_DESIGN=old for everyone, or
 * ?design=old for one visit (docs/specs/sign-in-redesign.md).
 */
export function showsNewDesign(design: string | string[] | undefined): boolean {
	return design === 'new' || (design !== 'old' && process.env.SIGN_IN_DESIGN !== 'old');
}
