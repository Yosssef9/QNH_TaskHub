USE [QNHDB];
GO
SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRY
  BEGIN TRANSACTION;
  IF OBJECT_ID(N'dbo.TM_oversight_groups', N'U') IS NULL
  BEGIN
    CREATE TABLE dbo.TM_oversight_groups (
      id INT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TM_oversight_groups PRIMARY KEY,
      name NVARCHAR(150) NOT NULL,
      version INT NOT NULL CONSTRAINT DF_TM_oversight_groups_version DEFAULT (1),
      created_by_user_id INT NOT NULL REFERENCES dbo.users(USER_ID),
      updated_by_user_id INT NOT NULL REFERENCES dbo.users(USER_ID),
      created_at_utc DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
      updated_at_utc DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
      CONSTRAINT CK_TM_oversight_groups_name CHECK (LEN(LTRIM(RTRIM(name))) > 0),
      CONSTRAINT UQ_TM_oversight_groups_name UNIQUE(name)
    );
    CREATE TABLE dbo.TM_oversight_members (
      group_id INT NOT NULL REFERENCES dbo.TM_oversight_groups(id),
      user_id INT NOT NULL REFERENCES dbo.TM_user_access(portal_user_id),
      permission_code VARCHAR(12) NOT NULL,
      CONSTRAINT PK_TM_oversight_members PRIMARY KEY (group_id,user_id),
      CONSTRAINT CK_TM_oversight_members_permission CHECK (permission_code IN ('READ_ONLY','EDIT'))
    );
    CREATE INDEX IX_TM_oversight_members_user ON dbo.TM_oversight_members(user_id,group_id)
      INCLUDE(permission_code);
    CREATE TABLE dbo.TM_oversight_group_activity (
      id BIGINT IDENTITY(1,1) NOT NULL CONSTRAINT PK_TM_oversight_group_activity PRIMARY KEY,
      group_id INT NOT NULL,
      actor_user_id INT NOT NULL REFERENCES dbo.users(USER_ID),
      action_code VARCHAR(12) NOT NULL CHECK (action_code IN ('CREATE','UPDATE','DELETE')),
      before_json NVARCHAR(MAX) NULL,
      after_json NVARCHAR(MAX) NULL,
      created_at_utc DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME()
    );
  END;
  IF OBJECT_ID(N'dbo.TM_oversight_members', N'U') IS NULL OR
     OBJECT_ID(N'dbo.TM_oversight_group_activity', N'U') IS NULL
    THROW 57601, 'Oversight schema is incomplete.', 1;
  COMMIT TRANSACTION;
END TRY
BEGIN CATCH
  IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
  THROW;
END CATCH;
GO
