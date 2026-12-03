from base import *
from scene import scene

S = []  # (id, group, title, note, html)


def add(id_, group, title, note, html):
    S.append((id_, group, title, note, html))


def today(spot=None, dark=False):
    th = "dark" if dark else "light"
    inner = f'''<div class="body">
{topbar("Good morning, Rahul", "Tuesday, 8 December", dark=dark)}
<div class="stack">
  <div class="card navy" style="padding:20px">
    <div class="row between top"><div><div class="eyebrow" style="color:#FFB15C">Today's session</div>
      <div class="h2" style="margin-top:6px">Lower back · Day 9</div>
      <div class="muted small" style="margin-top:4px">5 exercises · about 14 minutes</div></div>
      {ring(0.62, 74, 7, "62", "", color="#FF8A1F", track="rgba(255,255,255,.14)", fs=22, ink="#F7F5EF")}</div>
    <div class="btn" style="margin-top:18px">{ic("play", 18)} Start session</div>
  </div>
  <div class="g2">
    <div class="card" style="padding:16px"><div class="row" style="gap:8px">{ic("flame", 18, cls="", style="color:#FF7800")}<span class="tiny muted" style="font-weight:600">Streak</span></div>
      <div style="font-size:30px;font-weight:700;letter-spacing:-.03em;margin-top:8px">12 <span class="small muted" style="font-weight:500">days</span></div></div>
    <div class="card" style="padding:16px"><div class="row" style="gap:8px">{ic("star", 18, style="color:#FF7800")}<span class="tiny muted" style="font-weight:600">Form Mastery</span></div>
      <div style="font-size:30px;font-weight:700;letter-spacing:-.03em;margin-top:8px">84<span class="small muted" style="font-weight:500">/100</span></div></div>
  </div>
  <div class="card warm" style="padding:16px"><div class="row">
    {scene(0.6, "mist", u="td" + str(spot) + th, w=86, h=64)}
    <div style="flex:1"><div class="tiny muted" style="font-weight:600">Life Goal · stage 3 of 5</div><div class="h3" style="margin-top:2px">Walk to the temple</div>
    <div class="bar" style="margin-top:8px"><i style="width:60%"></i></div></div>{ic("chev", 18)}</div></div>
  <div class="card" style="padding:14px 16px"><div class="row">{person(42, 1)}<div style="flex:1"><div class="h3" style="font-size:15px">Dr. Anita Rao</div><div class="tiny muted">Your physio · replied 10 min ago</div></div><div class="iconbtn" style="width:40px;height:40px">{ic("chat", 18)}</div></div></div>
</div></div>{nav("Today", dark=dark, spot=spot)}'''
    return screen(inner, th)
