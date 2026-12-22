import random

from personal_agent.desktop_pet import PetBrain, enabled, set_enabled


def test_pet_stays_on_the_floor_inside_the_work_area():
    brain = PetBrain((0, 0, 800, 600), size=(150, 170), rng=random.Random(3))
    for _ in range(3000):
        brain.step(1 / 30)
        assert 0 <= brain.x <= 800 - 150
        assert brain.y == 600 - 170
    assert brain.mode in {'idle', 'walk', 'look', 'wave'}


def test_pet_walks_and_turns_around():
    brain = PetBrain((0, 0, 400, 600), size=(150, 170), rng=random.Random(1))
    seen, xs = set(), set()
    for _ in range(4000):
        seen.add(brain.step(1 / 30)['facing'])
        xs.add(int(brain.x))
    assert seen == {-1, 1}
    assert len(xs) > 50


def test_pet_stands_still_while_chatting():
    brain = PetBrain((0, 0, 800, 600), rng=random.Random(2))
    brain.mode, brain.timer = 'walk', 10
    x = brain.x
    for _ in range(60):
        assert brain.step(1 / 30, paused=True)['mode'] == 'chat'
    assert brain.x == x


def test_pet_setting_is_remembered(tmp_path):
    assert enabled(tmp_path)
    set_enabled(tmp_path, False)
    assert not enabled(tmp_path)
    set_enabled(tmp_path, True)
    assert enabled(tmp_path)
