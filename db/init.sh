#!/bin/sh
set -e

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" <<-EOSQL
  create role app login password '$APP_DB_PASSWORD' nosuperuser nobypassrls;
  create database sourced owner app;
EOSQL

psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname sourced <<-EOSQL
  create extension if not exists vector;
EOSQL
