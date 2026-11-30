#!/usr/bin/env bash
# Run in Git Bash/WSL with the server running and the database seeded (npm run seed).
B=http://localhost:3000
J='Content-Type: application/json'
id() { node -pe "JSON.parse(require('fs').readFileSync(0))$1"; }
run() { echo; echo "\$ curl --include $*"; curl --include -s "$@" | sed 's/\r$//' | grep -v -E '^(Date|ETag|Connection|Keep-Alive|X-Powered-By|Vary):'; echo; }

AUTHOR=$(curl -s $B/api/authors | id '[0].id')
BOOK=$(curl -s "$B/api/books?limit=1" | id '[0].id')
GHOST=000000000000000000000000
NEW="{\"title\":\"Neuromancer\",\"author\":\"$AUTHOR\",\"year\":1984,\"genre\":\"fiction\",\"tags\":[\"cyberpunk\"]}"

run "$B/api/books?genre=fantasy&sort=year&order=desc&limit=2"
run "$B/api/books/$BOOK"
run "$B/api/stats"
run -X POST $B/api/books -H "$J" -d "$NEW"
NEWID=$(curl -s -X POST $B/api/books -H "$J" -d "{\"title\":\"Count Zero\",\"author\":\"$AUTHOR\",\"year\":1986}" | id '.id')
run -X POST $B/api/books -H "$J" -d "{\"title\":\"\",\"author\":\"$AUTHOR\",\"year\":3000,\"genre\":\"nope\"}"
run -X POST $B/api/books -H "$J" -d "{\"title\":\"Mona Lisa Overdrive\",\"author\":\"$AUTHOR\",\"year\":1988,\"read\":false,\"rating\":4}"
run "$B/api/books/abc"
run "$B/api/books/$GHOST"
run -X POST $B/api/books -H "$J" -d "{\"title\":\"X\",\"author\":\"$GHOST\",\"year\":2000}"
run -X POST $B/api/books -H "$J" -d "${NEW/Neuromancer/NEUROMANCER}"
run -X DELETE $B/api/authors/$AUTHOR
run -X PATCH $B/api/books/$NEWID -H "$J" -d '{"read":true,"rating":5}'
run "$B/api/stats"
run -X DELETE $B/api/books/$NEWID
run -X DELETE $B/api/books/$NEWID