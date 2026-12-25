import os
import unittest
from unittest.mock import Mock, patch

from langchain_core.embeddings import Embeddings
from langchain_core.runnables import RunnableLambda

from app import INSUFFICIENT_TRANSCRIPT, TranscriptAnswer, app, rag_chain_store


class TestEmbeddings(Embeddings):
    def embed_documents(self, texts):
        return [[1.0, 0.0] for _ in texts]

    def embed_query(self, text):
        return [1.0, 0.0] if "meeting" in text else [0.0, 1.0]


class TranscriptChatTests(unittest.TestCase):
    transcript = "The meeting was held in Montreal."
    video_id = "abcdefghijk"

    def setUp(self):
        self.client = app.test_client()
        self.generate = Mock()
        key_env = patch.dict(os.environ, GOOGLE_API_KEY="test")
        key_env.start()
        self.addCleanup(key_env.stop)
        self.addCleanup(rag_chain_store.pop, (self.video_id, "test"), None)
        with patch("app.get_transcript", return_value=self.transcript), \
             patch("app.GoogleGenerativeAIEmbeddings", return_value=TestEmbeddings()) as embeddings, \
             patch("app.ChatGoogleGenerativeAI") as gemini:
            gemini.return_value.with_structured_output.return_value = RunnableLambda(
                lambda prompt: self.generate(prompt)
            )
            response = self.client.post(
                "/load_video",
                json={"url": f"https://youtu.be/{self.video_id}"},
            )
            self.assertEqual(response.status_code, 200, response.get_json())
            embeddings.assert_called_once_with(model="models/gemini-embedding-001", google_api_key="test")
            gemini.assert_called_once()

    def ask(self, question):
        response = self.client.post(
            "/chat",
            json={"question": question, "video_id": self.video_id},
        )
        self.assertEqual(response.status_code, 200, response.get_json())
        return response.get_json()["answer"]

    def test_supported_answer(self):
        self.generate.return_value = TranscriptAnswer(
            answer="Montreal.", supporting_quotes=[self.transcript]
        )
        self.assertEqual(self.ask("Where was the meeting?"), "Montreal.")
        self.generate.assert_called_once()
        self.assertIn(self.transcript, self.generate.call_args.args[0].to_string())

    def test_unrelated_question_skips_generation(self):
        self.assertEqual(self.ask("How far away is the moon?"), INSUFFICIENT_TRANSCRIPT)
        self.generate.assert_not_called()

    def test_related_passage_without_the_requested_detail(self):
        self.generate.return_value = TranscriptAnswer(answer="", supporting_quotes=[])
        self.assertEqual(self.ask("When was the meeting?"), INSUFFICIENT_TRANSCRIPT)
        self.generate.assert_called_once()

    def test_unsupported_answer_is_withheld(self):
        for quotes in ([], [""], [self.transcript, "It was held on Monday."]):
            with self.subTest(quotes=quotes):
                self.generate.return_value = TranscriptAnswer(answer="Monday.", supporting_quotes=quotes)
                self.assertEqual(self.ask("When was the meeting?"), INSUFFICIENT_TRANSCRIPT)

    def test_unloaded_video(self):
        response = self.client.post(
            "/chat",
            json={"question": "Where was the meeting?", "video_id": "other-video"},
        )
        self.assertEqual(response.status_code, 404)
        self.assertIn("error", response.get_json())
        self.generate.assert_not_called()

    def test_extension_key_overrides_environment(self):
        payload = {"question": "Where was the meeting?", "video_id": self.video_id}
        for header, expected in [("Google test", 200), ("Google test, OpenAI unused", 200),
                                 ("Google different-key", 404)]:
            with self.subTest(expected=expected):
                self.generate.return_value = TranscriptAnswer(answer="", supporting_quotes=[])
                response = self.client.post("/chat", headers={"Authorization": header}, json=payload)
                self.assertEqual(response.status_code, expected)

    def test_missing_key_reports_configuration_error(self):
        with patch.dict(os.environ, GOOGLE_API_KEY="", GEMINI_API_KEY=""):
            response = self.client.post("/load_video", json={"url": f"https://youtu.be/{self.video_id}"})
        self.assertEqual(response.status_code, 400)
        self.assertIn("GOOGLE_API_KEY", response.get_json()["error"])
