/**
 * Deterministic synonym groups: any member counts as the others when matching a job keyword.
 * Only true equivalents belong here (an abbreviation, a vendor prefix, a common respelling), never
 * "related" skills: knowing Docker does not evidence Kubernetes. "Go" is left out on purpose,
 * because as a plain word it appears in ordinary prose.
 */
export const ALIAS_GROUPS: readonly (readonly string[])[] = [
  ["javascript", "js", "ecmascript"],
  ["typescript", "ts"],
  ["kubernetes", "k8s"],
  ["postgresql", "postgres", "psql"],
  ["machine learning", "ml"],
  ["artificial intelligence", "ai"],
  ["amazon web services", "aws"],
  ["google cloud platform", "google cloud", "gcp"],
  ["microsoft azure", "azure"],
  ["ci/cd", "cicd", "continuous integration", "continuous delivery", "continuous deployment"],
  ["node.js", "nodejs", "node"],
  ["react", "react.js", "reactjs"],
  ["vue", "vue.js", "vuejs"],
  ["angular", "angularjs"],
  ["next.js", "nextjs"],
  ["mongodb", "mongo"],
  ["dotnet", ".net", "asp.net"],
  ["c#", "csharp"],
  ["c++", "cpp"],
  ["natural language processing", "nlp"],
  ["large language models", "llm"],
  ["object oriented programming", "oop", "object oriented"],
  ["test driven development", "tdd"],
  ["infrastructure as code", "iac"],
  ["user interface", "ui"],
  ["user experience", "ux"],
  ["scikit-learn", "sklearn", "scikit learn"],
  ["spark", "apache spark", "pyspark"],
  ["airflow", "apache airflow"],
  ["kafka", "apache kafka"],
  ["hadoop", "apache hadoop"],
  ["elasticsearch", "elastic search"],
  ["sql server", "mssql", "ms sql"],
  ["rest api", "restful api", "restful"],
  ["graphql", "graph ql"],
  ["power bi", "powerbi"],
  ["google bigquery", "bigquery"],
  ["amazon s3", "s3"],
  ["github actions", "gh actions"],
  ["extract transform load", "etl"],
  ["site reliability engineering", "sre"],
  ["software development life cycle", "sdlc"],
];

/** Related keywords an interview question may group together to stay humane. */
export const KEYWORD_CATEGORIES: readonly { label: string; members: readonly string[] }[] = [
  { label: "cloud platforms", members: ["aws", "azure", "gcp", "google cloud", "cloud"] },
  {
    label: "workflow orchestration",
    members: ["airflow", "dagster", "prefect", "luigi", "orchestration", "dbt"],
  },
  {
    label: "containers and infrastructure",
    members: [
      "docker",
      "kubernetes",
      "terraform",
      "helm",
      "ansible",
      "iac",
      "infrastructure as code",
    ],
  },
  {
    label: "CI/CD tooling",
    members: ["ci/cd", "jenkins", "github actions", "gitlab ci", "circleci"],
  },
  {
    label: "big data tools",
    members: ["spark", "hadoop", "kafka", "flink", "hive", "databricks", "snowflake", "bigquery"],
  },
  {
    label: "databases",
    members: ["sql", "postgresql", "mysql", "mongodb", "redis", "dynamodb", "oracle", "nosql"],
  },
  {
    label: "machine learning libraries",
    members: ["tensorflow", "pytorch", "scikit-learn", "keras", "xgboost", "machine learning"],
  },
  {
    label: "front-end frameworks",
    members: ["react", "angular", "vue", "next.js", "svelte", "redux"],
  },
  {
    label: "monitoring and observability",
    members: ["prometheus", "grafana", "datadog", "splunk", "monitoring", "observability"],
  },
  { label: "testing", members: ["jest", "pytest", "selenium", "cypress", "tdd", "unit testing"] },
];

/**
 * Near neighbours used ONLY to find evidence worth showing the user ("this bullet is about the
 * same thing"). They never count towards coverage.
 */
export const RELATED_TERMS: Readonly<Record<string, readonly string[]>> = {
  spark: ["pyspark", "hadoop", "mapreduce", "distributed", "big data", "databricks"],
  airflow: ["dag", "orchestrat", "scheduler", "workflow", "prefect", "dagster", "luigi", "cron"],
  kubernetes: ["docker", "container", "helm", "eks", "gke", "orchestrat"],
  docker: ["container", "kubernetes", "compose"],
  terraform: ["infrastructure", "cloudformation", "provision"],
  kafka: ["streaming", "event", "queue", "pubsub", "kinesis", "rabbitmq"],
  snowflake: ["warehouse", "redshift", "bigquery", "synapse"],
  aws: ["ec2", "lambda", "s3", "cloud", "redshift", "dynamodb"],
  etl: ["pipeline", "ingest", "transform", "elt"],
  "ci/cd": ["pipeline", "jenkins", "deploy", "release", "automation"],
  "machine learning": ["model", "training", "prediction", "classifier", "scikit"],
  tableau: ["dashboard", "visualization", "power bi", "looker"],
  agile: ["scrum", "sprint", "kanban", "standup"],
  leadership: ["led", "mentor", "managed", "team lead"],
  "rest api": ["endpoint", "http", "api", "flask", "fastapi", "express"],
  sql: ["query", "queries", "database", "postgres", "mysql"],
};
