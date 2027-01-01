-- Rollback round5: restore prior definitions of
-- band_emp_submit_expense_inner (sql/band-employee-submit-fix-2027-01-02.sql),
-- band_emp42_movements (sql/band-employee-movements-union-fix-2027-01-02.sql),
-- band_emp_home (sql/band-employee-round3-2027-01-02.sql).
-- Organization backfill is data-correcting; not reverted.
select true as band_round5_rollback_ready;
