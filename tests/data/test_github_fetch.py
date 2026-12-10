from http.client import HTTPException
from pathlib import Path
from unittest import TestCase
from unittest.mock import call, patch
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler
import io
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
from story_data.data_updates import API, DOWNLOAD, UpdateError, fetch_json


class GithubFetchTests(TestCase):
    def setUp(self):
        self.addCleanup(patch.stopall)
        patch.dict("story_data.data_updates.os.environ", {"GITHUB_TOKEN": ""}).start()
        self.open = patch("story_data.data_updates.urlopen").start()
        self.sleep = patch("story_data.data_updates.sleep").start()
        self.url = API + "/releases?per_page=100&page=1"

    def response(self):
        return io.BytesIO(b'\xef\xbb\xbf{"ok": true}')

    def error(self, code, headers=None):
        return HTTPError(self.url, code, "request failed", headers or {}, None)

    def test_api_token_is_not_forwarded_on_redirect(self):
        with patch.dict("story_data.data_updates.os.environ", {"GITHUB_TOKEN": "test-token"}):
            self.open.return_value = self.response()
            self.assertEqual(fetch_json(self.url), {"ok": True})
        request = self.open.call_args.args[0]
        self.assertEqual(request.get_header("Authorization"), "Bearer test-token")
        redirected = HTTPRedirectHandler().redirect_request(
            request, None, 302, "Found", {}, DOWNLOAD + "test/manifest.json"
        )
        self.assertIsNone(redirected.get_header("Authorization"))

    def test_token_is_only_sent_to_https_github_api(self):
        urls = (
            DOWNLOAD + "test/manifest.json",
            "https://release-assets.githubusercontent.com/manifest.json",
            "https://api.github.com.example.com/releases",
            "http://api.github.com/repos/test/releases",
        )
        with patch.dict("story_data.data_updates.os.environ", {"GITHUB_TOKEN": "test-token"}):
            for url in urls:
                with self.subTest(url=url):
                    self.open.return_value = self.response()
                    fetch_json(url)
                    self.assertIsNone(self.open.call_args.args[0].get_header("Authorization"))

    def test_public_api_works_without_a_token(self):
        self.open.return_value = self.response()
        self.assertEqual(fetch_json(self.url), {"ok": True})
        self.assertIsNone(self.open.call_args.args[0].get_header("Authorization"))
        self.sleep.assert_not_called()

    def test_rate_limit_waits_for_retry_after_or_reset(self):
        cases = (
            (429, {"Retry-After": "3"}, 3),
            (403, {"Retry-After": "4"}, 4),
            (403, {"X-RateLimit-Remaining": "0", "X-RateLimit-Reset": "1004"}, 5),
            (429, {}, 60),
            (429, {"Retry-After": "invalid"}, 60),
        )
        with patch("story_data.data_updates.time", return_value=1000):
            for code, headers, delay in cases:
                with self.subTest(code=code, headers=headers):
                    self.open.reset_mock()
                    self.sleep.reset_mock()
                    self.open.side_effect = [self.error(code, headers), self.response()]
                    self.assertEqual(fetch_json(self.url), {"ok": True})
                    self.assertEqual(self.open.call_count, 2)
                    self.sleep.assert_called_once_with(delay)

    def test_network_and_server_failures_recover_with_backoff(self):
        self.open.side_effect = [URLError("temporary failure"), self.error(503), self.response()]
        self.assertEqual(fetch_json(self.url), {"ok": True})
        self.assertEqual(self.sleep.call_args_list, [call(1), call(2)])

    def test_persistent_transient_failures_stop_after_three_attempts(self):
        for error in (
            self.error(502),
            URLError("offline"),
            TimeoutError("timeout"),
            HTTPException("connection closed"),
        ):
            with self.subTest(error=type(error).__name__):
                self.open.reset_mock()
                self.sleep.reset_mock()
                self.open.side_effect = error
                with self.assertRaises(UpdateError) as caught:
                    fetch_json(self.url)
                self.assertEqual(caught.exception.status, 502)
                self.assertEqual(self.open.call_count, 3)
                self.assertEqual(self.sleep.call_args_list, [call(1), call(2)])

    def test_permanent_http_errors_fail_without_retry(self):
        for code in (401, 403, 404):
            with self.subTest(code=code):
                self.open.reset_mock()
                self.open.side_effect = self.error(code)
                with self.assertRaisesRegex(UpdateError, f"HTTP {code}"):
                    fetch_json(self.url)
                self.assertEqual(self.open.call_count, 1)
                self.sleep.assert_not_called()

    def test_long_rate_limit_fails_without_retrying_early(self):
        self.open.side_effect = self.error(429, {"Retry-After": "3600"})
        with self.assertRaisesRegex(UpdateError, "HTTP 429"):
            fetch_json(self.url)
        self.assertEqual(self.open.call_count, 1)
        self.sleep.assert_not_called()

    def test_invalid_or_oversized_json_is_not_retried(self):
        with patch("story_data.data_updates.JSON_LIMIT", 20):
            for payload in (b"invalid json", b"x" * 21):
                with self.subTest(payload=payload):
                    self.open.reset_mock()
                    self.open.return_value = io.BytesIO(payload)
                    with self.assertRaises(UpdateError):
                        fetch_json(self.url)
                    self.assertEqual(self.open.call_count, 1)
                    self.sleep.assert_not_called()
