#!/bin/sh
# Produce a fictional conversation locally on macOS.
set -eu
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
say -v Milena -r 155 -o "$tmp/visit.aiff" 'Что вас беспокоит? [[slnc 800]] У меня сухой кашель и насморк. [[slnc 900]] Болею уже три дня. [[slnc 800]] Температура тридцать восемь. [[slnc 900]] Рост сто семьдесят. Вес шестьдесят. [[slnc 700]] Давление сто двадцать на восемьдесят. [[slnc 600]] Аллергии нет.'
ffmpeg -loglevel error -y -i "$tmp/visit.aiff" -ar 48000 -ac 1 "$tmp/visit.wav"
node tests/voice.mjs "$tmp/visit.wav"
