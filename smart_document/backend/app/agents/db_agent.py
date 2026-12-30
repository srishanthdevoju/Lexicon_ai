import os
import json
import time
import uuid
import logging
import asyncio
from supabase import create_client, Client
from app.core.config import settings, dotenv_path

logger = logging.getLogger(__name__)

def is_valid_uuid(val: str) -> bool:
    if not val:
        return False
    try:
        uuid.UUID(str(val))
        return True
    except (ValueError, AttributeError, TypeError):
        return False

class MissingDBCredentialsError(ValueError):
    pass

class DatabaseExecutionError(RuntimeError):
    pass

class DBAgent:
    def __init__(self):
        self._client = None

    @property
    def client(self) -> Client:
        import os
        from dotenv import load_dotenv
        from app.core.config import dotenv_path
        load_dotenv(dotenv_path, override=True)

        supabase_url = os.getenv("SUPABASE_URL", settings.SUPABASE_URL)
        supabase_key = os.getenv("SUPABASE_KEY", settings.SUPABASE_KEY)

        if (
            not supabase_url
            or supabase_url.strip() == ""
            or not supabase_key
            or supabase_key.strip() == ""
        ):
            raise MissingDBCredentialsError("Supabase credentials (SUPABASE_URL and SUPABASE_KEY) are not configured in the environment.")
        
        if (
            self._client is None 
            or getattr(self, "_last_url", None) != supabase_url 
            or getattr(self, "_last_key", None) != supabase_key
        ):
            self._client = create_client(supabase_url, supabase_key)
            self._last_url = supabase_url
            self._last_key = supabase_key
            
        return self._client

    async def save_analysis(
        self,
        document_id: str,
        user_id: str,
        filename: str,
        summary: dict,
        risks: list,
        clauses: dict,
        metadata: dict,
        inconsistency_score: float = 0.0,
        inconsistencies: list = None,
        content_hash: str = None
    ) -> dict:
        """
        Inserts document analysis results into the Supabase 'analyses' table.
        Runs the synchronous database operations in an executor to avoid blocking the event loop.
        """
        try:
            supabase_client = self.client
        except MissingDBCredentialsError as e:
            raise e

        # Calculate a simple risk score from severity weights
        risk_score = 0.0
        if risks:
            total_weight = sum(r.get("severity_weight", 1) for r in risks)
            max_possible = len(risks) * 3  # max weight is 3 (High)
            risk_score = round((total_weight / max_possible) * 10, 2) if max_possible > 0 else 0.0

        # Extract document_type from metadata
        document_type = metadata.get("document_type", "Unknown")

        data = {
            "document_id": document_id,
            "user_id": user_id,
            "filename": filename,
            "document_type": document_type,
            "summary": summary,
            "risks": risks,
            "clauses": clauses,
            "metadata": metadata,
            "risk_score": risk_score,
            "inconsistency_score": inconsistency_score,
            "inconsistencies": inconsistencies or [],
            "status": "completed",
            "notes": content_hash or "",
            "review_status": "pending",
        }

        def _execute_insert():
            return supabase_client.table("analyses").insert(data).execute()

        try:
            logger.info(f"Saving analysis for document ID {document_id} to table 'analyses'")
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(None, _execute_insert)
            return response.data
        except Exception as e:
            logger.error(f"Failed to insert analysis records into Supabase: {str(e)}", exc_info=True)
            raise DatabaseExecutionError(f"Database insertion failed: {str(e)}")

    async def find_analysis_by_hash(self, content_hash: str, user_id: str) -> dict:
        """
        Finds an existing analysis by its content hash for the same user.
        Used to return cached results for identical document uploads.
        """
        try:
            supabase_client = self.client
        except MissingDBCredentialsError:
            return None

        def _execute():
            return supabase_client.table("analyses").select("*").eq(
                "notes", content_hash
            ).eq("user_id", user_id).limit(1).execute()

        try:
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(None, _execute)
            if response.data and len(response.data) > 0:
                return response.data[0]
            return None
        except Exception as e:
            logger.error(f"Failed to find analysis by hash: {str(e)}")
            return None

    async def list_analyses(self, user_id: str = None, limit: int = 50) -> list:
        """
        Lists recent analyses from Supabase, optionally filtered by user_id.
        Returns a list of analysis summary records.
        """
        try:
            supabase_client = self.client
        except MissingDBCredentialsError:
            raise

        def _execute_query():
            query = supabase_client.table("analyses").select(
                "document_id, filename, document_type, risk_score, status, created_at, user_id"
            ).order("created_at", desc=True).limit(limit)

            if user_id:
                query = query.eq("user_id", user_id)

            return query.execute()

        try:
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(None, _execute_query)
            return response.data or []
        except Exception as e:
            logger.error(f"Failed to list analyses from Supabase: {str(e)}", exc_info=True)
            raise DatabaseExecutionError(f"Database query failed: {str(e)}")

    async def get_analysis(self, document_id: str) -> dict:
        """
        Fetches a single analysis record from Supabase by document_id.
        """
        try:
            supabase_client = self.client
        except MissingDBCredentialsError:
            raise

        def _execute_query():
            return supabase_client.table("analyses").select("*").eq(
                "document_id", document_id
            ).single().execute()

        try:
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(None, _execute_query)
            return response.data
        except Exception as e:
            logger.error(f"Failed to get analysis {document_id}: {str(e)}", exc_info=True)
            raise DatabaseExecutionError(f"Database query failed: {str(e)}")

    # --- Notes Methods ---

    async def save_note(self, document_id: str, user_id: str, content: str) -> dict:
        """Creates a new note."""
        supabase_client = self.client
        
        # Clean document_id
        doc_id = None
        if document_id and str(document_id).strip().lower() not in ("none", "null", ""):
            doc_id = document_id
            
        data = {
            "document_id": doc_id,
            "user_id": user_id,
            "content": content
        }
        def _execute():
            return supabase_client.table("notes").insert(data).execute()
        
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, _execute)
        return response.data[0] if response.data else {}

    async def get_notes(self, document_id: str, user_id: str = None) -> list:
        """Fetches notes for a specific document, optionally filtered by user_id."""
        supabase_client = self.client
        def _execute():
            query = supabase_client.table("notes").select("*").eq("document_id", document_id)
            if user_id:
                query = query.eq("user_id", user_id)
            return query.order("created_at", desc=True).execute()
        
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, _execute)
        return response.data or []

    async def update_note(self, note_id: int, user_id: str, content: str) -> dict:
        """Updates an existing note."""
        supabase_client = self.client
        def _execute():
            return supabase_client.table("notes").update({
                "content": content,
                "updated_at": "now()"
            }).eq("id", note_id).eq("user_id", user_id).execute()
        
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, _execute)
        return response.data[0] if response.data else {}

    async def delete_note(self, note_id: int, user_id: str) -> bool:
        """Deletes a note."""
        supabase_client = self.client
        def _execute():
            return supabase_client.table("notes").delete().eq("id", note_id).eq("user_id", user_id).execute()
        
        loop = asyncio.get_running_loop()
        await loop.run_in_executor(None, _execute)
        return True

    async def list_all_notes(self, user_id: str) -> list:
        """Lists all notes for a user across all documents, joining with analyses to get the filename."""
        supabase_client = self.client
        def _execute():
            return supabase_client.table("notes").select("*, analyses(filename)").eq("user_id", user_id).order("created_at", desc=True).execute()
        
        loop = asyncio.get_running_loop()
        response = await loop.run_in_executor(None, _execute)
        return response.data or []

    async def get_notes_count_map(self, user_id: str = None) -> dict:
        """Returns a mapping of document_id -> notes_count for a user."""
        supabase_client = self.client
        def _execute():
            query = supabase_client.table("notes").select("document_id")
            if user_id:
                query = query.eq("user_id", user_id)
            return query.execute()
        
        try:
            loop = asyncio.get_running_loop()
            response = await loop.run_in_executor(None, _execute)
            counts = {}
            for item in (response.data or []):
                doc_id = item["document_id"]
                counts[doc_id] = counts.get(doc_id, 0) + 1
            return counts
        except Exception:
            return {}

    # --- Profile Completion ---

    async def complete_profile(self, user_id: str, name: str) -> dict:
        """
        Completes a user's profile after Google OAuth.
        Updates the profiles table with the user's name.
        """
        supabase_client = self.client
        loop = asyncio.get_running_loop()

        # Update the profile name
        def _update_profile():
            return supabase_client.table("profiles").update({
                "name": name
            }).eq("id", user_id).execute()

        await loop.run_in_executor(None, _update_profile)

        # Return the updated profile
        def _get_profile():
            return supabase_client.table("profiles").select("*").eq("id", user_id).single().execute()

        result = await loop.run_in_executor(None, _get_profile)
        return result.data or {}

    # --- Deal Bundle Methods ---

    async def create_deal_bundle(self, user_id: str, name: str, description: str, document_ids: list) -> dict:
        """Creates a new deal bundle. Falls back to local json file if database is not configured."""
        try:
            supabase_client = self.client
            data = {
                "user_id": user_id,
                "name": name,
                "description": description,
                "document_ids": document_ids,
                "inconsistency_report": {}
            }
            def _execute():
                return supabase_client.table("deal_bundles").insert(data).execute()
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, _execute)
            return res.data[0] if res.data else {}
        except (MissingDBCredentialsError, Exception) as e:
            logger.warning(f"Database error while creating deal bundle: {e}. Falling back to local storage.")
            import uuid
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            local_deals_path = os.path.join(uploads_dir, "deal_bundles.json")
            deals = []
            if os.path.exists(local_deals_path):
                try:
                    with open(local_deals_path, "r", encoding="utf-8") as f:
                        deals = json.load(f)
                except Exception:
                    pass
            new_deal = {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "name": name,
                "description": description,
                "document_ids": document_ids,
                "inconsistency_report": {},
                "created_at": "now"
            }
            deals.append(new_deal)
            with open(local_deals_path, "w", encoding="utf-8") as f:
                json.dump(deals, f, indent=2)
            return new_deal

    async def list_deal_bundles(self, user_id: str) -> list:
        """Lists all deal bundles for a user."""
        try:
            supabase_client = self.client
            def _execute():
                return supabase_client.table("deal_bundles").select("*").eq("user_id", user_id).order("created_at", desc=True).execute()
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, _execute)
            return res.data or []
        except (MissingDBCredentialsError, Exception) as e:
            logger.warning(f"Database error while listing deal bundles: {e}. Falling back to local storage.")
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            local_deals_path = os.path.join(uploads_dir, "deal_bundles.json")
            if os.path.exists(local_deals_path):
                try:
                    with open(local_deals_path, "r", encoding="utf-8") as f:
                        deals = json.load(f)
                    return [d for d in deals if d.get("user_id") == user_id]
                except Exception:
                    pass
            return []

    async def get_deal_bundle(self, deal_id: str) -> dict:
        """Retrieves a single deal bundle."""
        try:
            supabase_client = self.client
            def _execute():
                return supabase_client.table("deal_bundles").select("*").eq("id", deal_id).single().execute()
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, _execute)
            return res.data
        except (MissingDBCredentialsError, Exception) as e:
            logger.warning(f"Database error while getting deal bundle: {e}. Falling back to local storage.")
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            local_deals_path = os.path.join(uploads_dir, "deal_bundles.json")
            if os.path.exists(local_deals_path):
                try:
                    with open(local_deals_path, "r", encoding="utf-8") as f:
                        deals = json.load(f)
                    for d in deals:
                        if d.get("id") == deal_id:
                            return d
                except Exception:
                    pass
            return None

    async def update_deal_bundle_report(self, deal_id: str, report: dict) -> dict:
        """Updates the inconsistency report of a deal bundle."""
        try:
            supabase_client = self.client
            def _execute():
                return supabase_client.table("deal_bundles").update({"inconsistency_report": report}).eq("id", deal_id).execute()
            loop = asyncio.get_running_loop()
            res = await loop.run_in_executor(None, _execute)
            return res.data[0] if res.data else {}
        except (MissingDBCredentialsError, Exception) as e:
            logger.warning(f"Database error while updating deal bundle report: {e}. Falling back to local storage.")
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            local_deals_path = os.path.join(uploads_dir, "deal_bundles.json")
            if os.path.exists(local_deals_path):
                try:
                    with open(local_deals_path, "r", encoding="utf-8") as f:
                        deals = json.load(f)
                    for d in deals:
                        if d.get("id") == deal_id:
                            d["inconsistency_report"] = report
                            break
                    with open(local_deals_path, "w", encoding="utf-8") as f:
                        json.dump(deals, f, indent=2)
                    return {"id": deal_id, "inconsistency_report": report}
                except Exception:
                    pass
            return {}

    async def delete_deal_bundle(self, deal_id: str) -> bool:
        """Deletes a deal bundle."""
        try:
            supabase_client = self.client
            def _execute():
                return supabase_client.table("deal_bundles").delete().eq("id", deal_id).execute()
            loop = asyncio.get_running_loop()
            await loop.run_in_executor(None, _execute)
            return True
        except (MissingDBCredentialsError, Exception) as e:
            logger.warning(f"Database error while deleting deal bundle: {e}. Falling back to local storage.")
            uploads_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads")
            local_deals_path = os.path.join(uploads_dir, "deal_bundles.json")
            if os.path.exists(local_deals_path):
                try:
                    with open(local_deals_path, "r", encoding="utf-8") as f:
                        deals = json.load(f)
                    deals = [d for d in deals if d.get("id") != deal_id]
                    with open(local_deals_path, "w", encoding="utf-8") as f:
                        json.dump(deals, f, indent=2)
                    return True
                except Exception:
                    pass
            return False
