BEGIN;

CREATE FUNCTION private.reject_inactive_member_check_in()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = ''
AS $$
DECLARE
  member_status text;
BEGIN
  SELECT m.status INTO member_status FROM public.organization_members m
    WHERE m.organization_id = NEW.organization_id AND m.role = 'Member'
      AND (m.id = NEW.member_id OR (NEW.member_id IS NULL AND m.user_id = NEW.user_id))
    FOR SHARE;
  IF member_status = 'inactive' THEN
    RAISE EXCEPTION USING ERRCODE = 'PT403', MESSAGE = 'Inactive members cannot check in';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.reject_inactive_member_check_in() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.reject_inactive_member_check_in() TO service_role;

CREATE TRIGGER attendance_active_member_insert
  BEFORE INSERT ON public.attendance_logs FOR EACH ROW
  WHEN (NEW.status = 'active') EXECUTE FUNCTION private.reject_inactive_member_check_in();

CREATE TRIGGER attendance_active_member_change
  BEFORE UPDATE OF status, organization_id, member_id, user_id ON public.attendance_logs FOR EACH ROW
  WHEN (NEW.status = 'active' AND (OLD.status, OLD.organization_id, OLD.member_id, OLD.user_id)
    IS DISTINCT FROM (NEW.status, NEW.organization_id, NEW.member_id, NEW.user_id))
  EXECUTE FUNCTION private.reject_inactive_member_check_in();

COMMIT;
