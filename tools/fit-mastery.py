"""Fit pyBKT parameters from an approved, pseudonymous response export."""
import argparse
import json
from pathlib import Path
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from academy.mastery import trace
from tools.bake import atomic


def fit(path):
    import pandas as pd
    from pyBKT.models import Model

    df=pd.read_csv(path,dtype={"learner":str,"objective":str})
    fields=["learner","objective","position","correct"]
    if not set(fields).issubset(df.columns):raise ValueError("Expected learner, objective, position and correct columns.")
    data=df[fields].dropna()
    if len(data)!=len(df) or not data["correct"].isin([0,1]).all():
        raise ValueError("Each response needs an ID, objective, position, and a result of 0 or 1.")
    if data.duplicated(["learner","objective","position"]).any():raise ValueError("Response positions must be unique per skill and learner.")
    grouped=data.groupby("objective")
    skills=[name for name,rows in grouped if len(rows)>=30 and rows["learner"].nunique()>=8]
    if not skills:raise ValueError("No objective has at least 30 responses from at least eight learners.")
    defaults={"user_id":"learner","skill_name":"objective","order_id":"position","correct":"correct"}
    model=Model(seed=29,num_fits=5)
    model.fit(data=data[data["objective"].isin(skills)],defaults=defaults)
    result={}
    for skill,params in model.coef_.items():
        values={"prior":float(params["prior"]),"learn":float(params["learns"][0]),
                "guess":float(params["guesses"][0]),"slip":float(params["slips"][0])}
        trace([True,False],values)
        result[skill]=values
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input",type=Path)
    parser.add_argument("--output",type=Path,default=ROOT/"dist"/"mastery-parameters.json")
    args=parser.parse_args()
    try:
        values=fit(args.input)
        atomic(args.output,json.dumps(values,indent=2).encode())
        print(f"Fitted {len(values)} objectives to {args.output}")
    except (OSError,ValueError,ImportError) as error:
        parser.exit(1,f"Cannot fit mastery parameters: {error}\n")


if __name__=="__main__":
    main()
