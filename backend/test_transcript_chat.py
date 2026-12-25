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
    headers = {"Authorization": "Google test, OpenAI test"}

    def setUp(self):
        self.client = app.test_client()
        self.generate = Mock()
        self.addCleanup(rag_chain_store.pop, self.video_id, None)
        with patch("app.get_transcript", return_value=self.transcript), \
             patch("app.OpenAIEmbeddings", return_value=TestEmbeddings()), \
             patch("app.ChatGoogleGenerativeAI") as gemini:
            gemini.return_value.with_structured_output.return_value = RunnableLambda(
                lambda prompt: self.generate(prompt)
            )
            response = self.client.post(
                "/load_video", headers=self.headers,
                json={"url": f"https://youtu.be/{self.video_id}"},
            )
            self.assertEqual(response.status_code, 200, response.get_json())
            gemini.assert_called_once()

    def ask(self, question):
        response = self.client.post(
            "/chat", headers=self.headers,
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
            "/chat", headers=self.headers,
            json={"question": "Where was the meeting?", "video_id": "other-video"},
        )
        self.assertEqual(response.status_code, 404)
        self.assertIn("error", response.get_json())
        self.generate.assert_not_called()
