from personal_agent import voice_common


def test_placeholder_owner_name_is_never_spoken(monkeypatch):
    monkeypatch.setitem(voice_common.CONFIG, 'owner_name', 'Owner')
    monkeypatch.setitem(voice_common.CONFIG, 'owner_username', 'Diyorbek_Qsv')
    assert voice_common.owner_display() == 'Diyorbek'


def test_real_owner_name_wins(monkeypatch):
    monkeypatch.setitem(voice_common.CONFIG, 'owner_name', 'Diyor')
    assert voice_common.owner_display() == 'Diyor'
