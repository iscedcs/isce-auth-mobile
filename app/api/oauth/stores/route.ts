import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE } from '@/lib/oauth-proxy';

export const dynamic = 'force-dynamic';

const LYDYA_API = process.env.LYDYA_API_URL;

export interface ConnectableStore {
	id: string;
	name: string;
	slug: string;
	logoUrl: string | null;
	role: 'OWNER' | 'STAFF';
}

/** The list in a LYDYA answer, whichever envelope it came in. */
function listIn(body: unknown): unknown[] {
	const layers = [body, (body as any)?.data, (body as any)?.data?.data];
	return (layers.find(Array.isArray) as unknown[]) ?? [];
}

function toStore(raw: any, fallbackRole: 'OWNER' | 'STAFF'): ConnectableStore | null {
	if (typeof raw?.id !== 'string' || typeof raw?.name !== 'string') return null;
	return {
		id: raw.id,
		name: raw.name,
		slug: typeof raw.slug === 'string' ? raw.slug : '',
		logoUrl: typeof raw.logoUrl === 'string' ? raw.logoUrl : null,
		role: raw.role === 'STAFF' || raw.role === 'OWNER' ? raw.role : fallbackRole,
	};
}

async function getFromLydya(path: string, token: string): Promise<Response | null> {
	try {
		return await fetch(`${LYDYA_API}${path}`, {
			headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
			cache: 'no-store',
			signal: AbortSignal.timeout(8000),
		});
	} catch {
		return null;
	}
}

/**
 * The stores this person may connect an AI app to: the ones they own and the
 * ones they work in. The LYDYA API's /ai/stores lists both; until that is
 * live, /stores/mine gives the store they own.
 */
export async function GET() {
	const token = (await cookies()).get(SESSION_COOKIE)?.value;
	if (!token) return NextResponse.json({ reason: 'signed_out' }, { status: 401 });
	if (!LYDYA_API) return NextResponse.json({ message: 'LYDYA is not set up here.' }, { status: 503 });

	let res = await getFromLydya('/ai/stores', token);
	let role: 'OWNER' | 'STAFF' = 'STAFF';
	if (res?.status === 404) {
		res = await getFromLydya('/stores/mine?limit=50', token);
		role = 'OWNER';
	}
	if (!res) return NextResponse.json({ message: 'LYDYA is busy. Try again in a moment.' }, { status: 503 });
	if (res.status === 401) return NextResponse.json({ reason: 'signed_out' }, { status: 401 });
	// No seller profile yet answers 403: they have no store.
	if (!res.ok) {
		return res.status === 403
			? NextResponse.json({ stores: [] })
			: NextResponse.json({ message: 'LYDYA is busy. Try again in a moment.' }, { status: 503 });
	}

	const stores = listIn(await res.json().catch(() => null))
		.map((raw) => toStore(raw, role))
		.filter((store): store is ConnectableStore => store !== null);
	return NextResponse.json({ stores }, { headers: { 'cache-control': 'no-store' } });
}
