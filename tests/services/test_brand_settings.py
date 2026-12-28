import pytest

from app.services.settings import SettingsError, validate


def test_brand_fields_accept_safe_inputs_and_reset():
    assert validate({"logo_url": "", "primary_color": "#123abc"}) == {"logo_url": "", "primary_color": "#123abc"}
    assert validate({"logo_url": "https://merchant.example/logo.png"})["logo_url"].startswith("https://")

@pytest.mark.parametrize("key,value", [("logo_url","javascript:alert(1)"),("logo_url","http://example.org/logo"),("logo_url","https://u:p@host/logo"),("primary_color","red; background:url(x)")])
def test_brand_refuses_unsafe_inputs(key,value):
    with pytest.raises(SettingsError):
        validate({key:value})
