"""Flush inbound weighbridge, card reader and LED repeater at the east gate."""
from yard import ENTRY, _line
from facility import *


def checkpoint():
    z = ENTRY
    deck = Part('Weighbridge', 'Yard')
    # The tandem truck stops with all axles on the three linked load plates.
    deck.box(iron, 69.85, .014, z, 13.6, .018, 4.19)
    for i in range(3):
        x = 65.35 + 4.5*i
        deck.box(steel, x, .022, z, 4.45, .016, 3.86)
        for s in sides:
            deck.box(basalt, x, .032, z+s*1.06, 4.42, .006, .69)
            for j in range(18):
                _line(deck, track, x-2.13+j*.245, z+s*.73, x-2.02+j*.245, z+s*1.39, .031, .036)
            for dx in (-1.88, 1.88):
                deck.box(iron, x+dx, .034, z+s*1.65, .34, .013, .3)
                deck.cyl(chrome, x+dx, .043, z+s*1.65, .087, .012, count=10)
    for s in sides:
        for j in range(24):
            x = 63.38 + j*.56
            deck.box(amber if j%2 else iron, x, .075, z+2.03*s, .56, .121, .182)
        for x in (63.28, 76.46):
            deck.cyl(iron, x, .46, z+s*2.15, .088, .89, count=10)
            for h in (.47, .74):
                deck.cyl(amber, x, h, z+s*2.15, .091, .128, count=10)
    deck.finish()

    terminal = Part('ScaleTerminal', 'Yard', (65, 0, z-2.82))
    terminal.box(iron, 0, .166, 0, 1.2, .33, .667, .06)
    terminal.box(slate, 0, 1.265, 0, .89, 1.87, .47, .058)
    terminal.box(white, 0, 1.678, .25, .69, .79, .054)
    terminal.box(carbon, 0, 1.79, .286, .527, .274, .038)
    terminal.box(green, .21, 1.456, .29, .087, .08, .046)
    for j in range(7):
        terminal.box(iron, 0, .501+j*.07, .233, .612, .028, .048)
    terminal.box(iron, 0, 2.705, 0, 3.81, 1.07, .34, .058)
    terminal.box(carbon, 0, 2.705, .174, 3.64, .904, .042)
    terminal.box(slate, 0, 3.271, .141, 3.95, .081, .724, .025)
    terminal.finish()
    lettering('WB  /  01', 'ScaleTerminal', (0, 1.126, .246), .65, .124, paint)
