import { NextResponse } from 'next/server';
import seedJson from '@db/seed/bandarban-seed.json';

export async function GET(): Promise<NextResponse> {
  return NextResponse.json({
    division: seedJson.division,
    district: seedJson.district,
    upazilas: seedJson.upazilas,
  });
}
