# Two bookings at the same moment: the database lets exactly one through.
P="psql -d ${PGDATABASE:-bcrm_test} -At"
M=$($P -c "select id from masters where display_name='Master A'")
S=$($P -c "select id from services where master_id='$M' and kind='primary'")
run() { # $1 user, $2 sql, $3 delay-before, $4 label
  sleep $3; out=$($P 2>&1 <<SQL
set role authenticated; select set_config('request.jwt.claim.sub','$1',false) \g /dev/null
begin; $2; select pg_sleep(1.5) \g /dev/null
commit;
SQL
); echo "[$4] $(echo "$out" | grep -vE '^(SET|BEGIN|COMMIT)$' | tr '\n' ' ')"; }
echo "--- Test 1: two clients auto-book the same slot at the same moment"
$P -c "update masters set booking_mode='automatic' where id='$M'" >/dev/null
run cccccccc-0000-0000-0000-000000000001 "select request_booking('$M','$S','2027-02-01 10:00 Europe/Prague')" 0 client1 &
run cccccccc-0000-0000-0000-000000000002 "select request_booking('$M','$S','2027-02-01 10:00 Europe/Prague')" 0.3 client2 &
wait
echo "--- Test 2: a client requests (manual) while the master adds a visit over the same time"
$P -c "update masters set booking_mode='manual' where id='$M'" >/dev/null
run cccccccc-0000-0000-0000-000000000001 "select request_booking('$M','$S','2027-02-02 10:00 Europe/Prague')" 0 client1 &
run aaaaaaaa-0000-0000-0000-000000000001 "insert into appointments (master_id, client_id, starts_at, ends_at) select master_id, id, '2027-02-02 11:00 Europe/Prague', '2027-02-02 12:00 Europe/Prague' from clients where full_name='Client Two' returning 'master visit inserted'" 0.3 master &
wait
r1=$($P -c "select count(*) from appointments where starts_at::date='2027-02-01'")
r2=$($P -c "select (select count(*) from appointments where starts_at::date='2027-02-02' and status<>'cancelled') + (select count(*) from booking_requests where requested_starts_at::date='2027-02-02' and status='pending')")
echo "Feb 1 visits: $r1 (expect 1); Feb 2 visits + holds: $r2 (expect 1)"
[ "$r1" = 1 ] && [ "$r2" = 1 ] && echo "CONCURRENCY PASSED" || { echo "CONCURRENCY FAILED"; exit 1; }
