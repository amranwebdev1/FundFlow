import m001 from './001_initial';
import m002 from './002_indexes';

export const migrations = [m001, m002];
export const LATEST_SCHEMA_VERSION = migrations[migrations.length - 1].version;

// এই সংস্করণ থেকে নতুনতম পর্যন্ত ডেটার কাঠামো একই (শুধু ইনডেক্স বদলেছে),
// তাই এই সংস্করণের ব্যাকআপও রিস্টোর করা যায়। কাঠামো বদলালে এটি বাড়াতে হবে।
export const MIN_RESTORABLE_VERSION = 1;
